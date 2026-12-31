# Ting.gg Publisher · Unity 2020.3+ · UPM

`Tools → Ting.gg → Publisher` · `https://ting.gg`

## English

Extract the ZIP, add package.json from disk in Package Manager, then open the menu above. Choose the language, game UUID, test channel and target. Paste the scoped token and select an empty build folder. Stable changes the player release.

- EditorPrefs stores tokens locally without encryption by project, server, game, channel and target. Re-enter after upgrade. Clear the field to remove that token. Automatic publishing requires both the project switch and local approval for an empty folder, with separate Stable approval. Use a non-development build with debug filtering on. PDBs are excluded by the filter. For batch builds configure the same absolute path and call `TingPostBuildHook.BuildAndPublish(options)` so the editor waits for success. To retry, use Upload Existing Folder.
- Publish a dedicated Windows or Linux x64 build only. macOS is coming soon. Check every file, including hidden files. Remove source, `.git`, `.env` files and keys. Use unique printable ASCII paths of up to 240 characters, without links. The scan allows up to 150 GB and 10,000 entries including folders. Plan and signed manifest limits may be lower. Names and notes allow 120 and 2,000 UTF-16 units respectively.
- After an interruption check the draft in Studio or the CLI. Retry with identical files, game, target, channel and metadata. Verified files may be reused. Unfinished files restart after active grants expire. Cancelling locally cannot undo a release. An optional patch increment follows success.

## Deutsch

ZIP entpacken, package.json im Package Manager von der Festplatte hinzufügen und das Menü oben öffnen. Sprache, Spiel-UUID, Kanal test und Ziel auswählen. Passendes Token einfügen und leeren Build-Ordner wählen. Stable ändert die Live-Version.

- EditorPrefs speichert das Token lokal unverschlüsselt nach Projekt, Server, Spiel, Kanal und Ziel. Nach einem Upgrade neu eingeben, zum Entfernen das Feld leeren. Für Automatik den Projektschalter einschalten und den leeren Ordner lokal freigeben, für Stable separat. Einen Release-Build mit aktivem Debugfilter verwenden. Der Filter schließt PDB-Dateien aus. Im Batchmodus denselben absoluten Pfad und `TingPostBuildHook.BuildAndPublish(options)` verwenden, damit der Editor auf Erfolg wartet. Bei Wiederholung den vorhandenen Ordner hochladen.
- Nur einen eigenen Ausgabeordner für Windows oder Linux x64 veröffentlichen. macOS folgt später. Auch versteckte Dateien prüfen. Quellcode, `.git`, `.env`-Dateien und Schlüssel entfernen. Eindeutige Pfade mit bis zu 240 druckbaren ASCII-Zeichen ohne Verknüpfungen verwenden. Bis zu 150 GB und 10.000 Einträge einschließlich Ordner. Tarif und signiertes Manifest können diese Grenzen senken. Für Namen gelten 120 UTF-16-Einheiten, für Notizen 2.000.
- Nach einer Unterbrechung den Entwurf in Studio oder der CLI prüfen. Dateien, Spiel, Ziel, Kanal und Metadaten beibehalten. Geprüfte Dateien können wiederverwendet werden. Unfertige Dateien werden nach Ablauf der Freigaben komplett neu gesendet. Ein lokaler Abbruch macht eine Veröffentlichung nicht rückgängig. Nach Erfolg kann die Patchnummer automatisch steigen.

## Español

Extrae el ZIP, añade package.json desde el disco en Package Manager y abre el menú indicado. Elige idioma, UUID del juego, canal test y destino. Pega el token correspondiente y selecciona una carpeta vacía. Stable actualiza la versión pública.

- EditorPrefs guarda el token localmente sin cifrar por proyecto, servidor, juego, canal y destino. Vuelve a introducirlo tras actualizar o vacía el campo para eliminarlo. Para automatizar, activa la opción del proyecto y aprueba localmente la carpeta vacía, por separado para Stable. Usa una compilación de distribución con el filtro de depuración activado para excluir los PDB. En modo por lotes configura la misma ruta absoluta y llama a `TingPostBuildHook.BuildAndPublish(options)` para esperar al resultado. Al reintentar, sube la carpeta existente.
- Publica únicamente desde una carpeta exclusiva para Windows o Linux x64. macOS llegará más adelante. Revisa también los archivos ocultos. Retira el código fuente, `.git`, archivos `.env` y claves. Usa rutas únicas de hasta 240 caracteres ASCII imprimibles, sin enlaces. Hasta 150 GB y 10 000 entradas, incluidas carpetas. El plan y el manifiesto firmado pueden reducir los límites. El nombre admite 120 unidades UTF-16 y las notas, 2000.
- Tras una interrupción, revisa el borrador en Studio o la CLI. Conserva archivos, juego, destino, canal y metadatos. Se pueden reutilizar archivos verificados. Los incompletos se vuelven a enviar enteros al caducar los permisos de carga. Cancelar localmente no revierte una publicación. Puedes incrementar el parche al finalizar con éxito.

## Italiano

Estrai lo ZIP, aggiungi package.json dal disco in Package Manager e apri il menu indicato. Scegli lingua, UUID del gioco, canale test e destinazione. Incolla il token dedicato e seleziona una cartella vuota. Stable aggiorna la versione pubblica.

- EditorPrefs salva il token in locale senza cifratura per progetto, server, gioco, canale e destinazione. Reinseriscilo dopo un aggiornamento o svuota il campo per eliminarlo. Per automatizzare, abilita l’opzione del progetto e approva la cartella vuota in locale, separatamente per Stable. Usa una build di rilascio con il filtro di debug attivo che esclude i PDB. In modalità batch imposta lo stesso percorso assoluto e usa `TingPostBuildHook.BuildAndPublish(options)` per attendere il risultato. Per riprovare, carica la cartella esistente.
- Pubblica solo da una cartella dedicata a Windows o Linux x64. Il supporto per macOS arriverà in seguito. Controlla anche i file nascosti. Rimuovi sorgenti, `.git`, file `.env` e chiavi. Usa percorsi univoci fino a 240 caratteri ASCII stampabili, senza collegamenti. Fino a 150 GB e 10.000 elementi, cartelle incluse. Piano e manifesto firmato possono ridurre questi limiti. Il nome consente 120 unità UTF-16, le note 2.000.
- Dopo un’interruzione controlla la bozza in Studio o nella CLI. Riprova con gli stessi file, gioco, destinazione, canale e metadati. I file verificati possono essere riutilizzati. Quelli incompleti vengono ritrasmessi per intero alla scadenza delle autorizzazioni. Annullare in locale non ritira una pubblicazione. Puoi incrementare la patch dopo il successo.

## العربية

فك ضغط الملف وأضف package.json من القرص عبر Package Manager ثم افتح القائمة أعلاه. اختر اللغة ومعرّف اللعبة وقناة test والمنصة. ألصق الرمز المخصص واختر مجلد بناء فارغًا. تغيّر قناة stable الإصدار المتاح للاعبين.

- يحفظ EditorPrefs الرمز محليًا دون تشفير حسب المشروع والخادم واللعبة والقناة والمنصة. أدخله مجددًا بعد الترقية أو أفرغ الحقل لحذفه. للنشر التلقائي فعّل خيار المشروع ووافق محليًا على المجلد الفارغ، مع موافقة مستقلة لقناة Stable. استخدم إصدار توزيع مع تفعيل مرشح التصحيح لاستبعاد ملفات PDB. في الوضع الدفعي اضبط المسار المطلق نفسه واستدعِ ‎`TingPostBuildHook.BuildAndPublish(options)` لانتظار النجاح. لإعادة المحاولة ارفع المجلد الموجود.
- انشر من مجلد مخصص لإصدار Windows أو Linux بمعمارية x64 فقط. يتوفر دعم macOS لاحقًا. راجع الملفات المخفية أيضًا وأزل الشفرة المصدرية و‎`.git` وملفات ‎`.env` والمفاتيح. استخدم مسارات فريدة من 240 حرف ASCII قابلًا للطباعة كحد أقصى، دون روابط. الحد الأقصى 150 غيغابايت و10,000 عنصر بما فيها المجلدات. قد تفرض الخطة وملف البيان الموقّع حدودًا أقل. حدّ الاسم 120 وحدة UTF-16 والملاحظات 2000 وحدة.
- عند الانقطاع راجع المسودة في Studio أو CLI. أعد المحاولة بالملفات واللعبة والمنصة والقناة والبيانات نفسها. يمكن إعادة استخدام الملفات التي تم التحقق منها. تُرسل الملفات الناقصة كاملة عند انتهاء أذونات الرفع. الإلغاء المحلي لا يسحب إصدارًا منشورًا. يمكنك زيادة رقم التصحيح بعد النجاح.

## 中文

解压 ZIP，在 Package Manager 中从磁盘添加 package.json，打开上述菜单。选择语言、游戏 UUID、test 渠道和目标平台。粘贴专用令牌并选择空的构建目录。stable 会更新玩家使用的正式版本。

- EditorPrefs 按项目、服务器、游戏、频道和目标将令牌以明文保存在本机。升级后请重新输入，清空字段即可删除。自动发布需打开项目开关并在本地批准空目录，Stable 需单独批准。请使用正式构建并启用调试过滤以排除 PDB 文件。批处理请配置相同的绝对路径并调用 `TingPostBuildHook.BuildAndPublish(options)`，等待构建成功。重试时上传已有文件夹。
- 仅从专用目录发布 Windows 或 Linux x64 版本。macOS 支持即将推出。检查所有文件，包括隐藏文件。移除源代码、`.git`、`.env` 文件和密钥。路径必须唯一，最多 240 个可打印 ASCII 字符，不得包含链接。 上限为 150 GB 和 10,000 个条目（含目录）。套餐和签名清单可能限制实际容量。名称和说明分别限 120 和 2,000 个 UTF-16 代码单元。
- 中断后在 Studio 或 CLI 中检查草稿。使用相同的文件、游戏、目标、频道和元数据重试。已验证的文件可复用，未完成的文件会在上传授权过期后完整重传。本地取消无法撤回已发布的版本。可选择在成功后递增修订号。

## 日本語

ZIP を展開し、Package Manager でディスクから package.json を追加して上のメニューを開きます。言語、ゲーム UUID、test チャンネル、対象を選びます。専用トークンを貼り付けて空の出力先を選択します。stable は製品版を更新します。

- EditorPrefs はプロジェクト、サーバー、ゲーム、チャンネル、対象ごとにトークンをローカルに平文で保存します。更新後に再入力し、削除するには欄を空にします。自動公開にはプロジェクトの設定と空フォルダーのローカル承認が必要です。Stable は別途承認します。リリースビルドでデバッグフィルターを有効にして PDB を除きます。バッチでは同じ絶対パスを設定し、`TingPostBuildHook.BuildAndPublish(options)` で成功を待ちます。再試行では既存のフォルダーをアップロードします。
- Windows または Linux の x64 ビルド専用フォルダーから公開します。macOS は今後対応予定です。隠しファイルも確認し、ソース、`.git`、`.env` ファイル、鍵を除いてください。重複しない 240 文字以内の印字可能な ASCII パスを使い、リンクは含めません。 上限は 150 GB、フォルダーを含めて 10,000 項目です。プランや署名付きマニフェストにより上限が下がる場合があります。名前は 120、ノートは 2,000 UTF-16 コード単位までです。
- 中断後は Studio または CLI で下書きを確認し、同じファイル、ゲーム、対象、チャンネル、メタデータで再試行してください。検証済みファイルは再利用でき、未完了のファイルはアップロード許可の期限後に全体を再送します。手元で中止しても公開は取り消せません。成功時にパッチ番号を自動で増やせます。

## 한국어

ZIP을 풀고 Package Manager에서 디스크의 package.json을 추가한 후 위 메뉴를 엽니다. 언어, 게임 UUID, test 채널, 대상을 선택합니다. 전용 토큰을 붙여 넣고 빈 빌드 폴더를 선택합니다. stable은 실제 플레이어 버전을 변경합니다.

- EditorPrefs는 프로젝트, 서버, 게임, 채널 및 대상별 토큰을 로컬에 암호화 없이 저장합니다. 업그레이드 후 다시 입력하고 삭제할 때는 필드를 비우세요. 자동 게시에는 프로젝트 설정과 빈 폴더에 대한 로컬 승인이 필요하며 Stable은 따로 승인하세요. 릴리스 빌드에서 디버그 필터를 켜 PDB를 제외하세요. 배치 모드에서는 동일한 절대 경로를 지정하고 `TingPostBuildHook.BuildAndPublish(options)`로 성공을 기다리세요. 재시도 시 기존 폴더를 업로드하세요.
- Windows 또는 Linux x64 전용 빌드 폴더에서만 게시하세요. macOS는 추후 지원 예정입니다. 숨김 파일까지 확인해 소스 코드, `.git`, `.env` 파일과 키를 제외하세요. 중복되지 않는 인쇄 가능한 ASCII 경로를 최대 240자로 지정하고 링크는 제외하세요. 최대 150 GB와 폴더 포함 10,000개 항목을 허용합니다. 요금제와 서명된 매니페스트에 따라 한도가 낮아질 수 있습니다. 이름은 UTF-16 기준 120단위, 노트는 2,000단위까지입니다.
- 중단 후 Studio 또는 CLI에서 초안을 확인하세요. 파일, 게임, 대상, 채널과 메타데이터를 그대로 유지하고 재시도하세요. 검증된 파일은 재사용할 수 있고 미완료 파일은 업로드 권한이 만료되면 전부 다시 전송됩니다. 로컬에서 취소해도 게시된 버전은 철회되지 않습니다. 성공 시 패치 번호를 자동으로 올릴 수 있습니다.

## Français

Extrayez le ZIP, ajoutez package.json depuis le disque dans Package Manager, puis ouvrez le menu ci-dessus. Choisissez la langue, l’UUID du jeu, le canal test et la cible. Collez le jeton dédié et sélectionnez un dossier de compilation vide. Stable met à jour la version publique des joueurs.

- EditorPrefs stocke les jetons localement sans chiffrement par projet, serveur, jeu, canal et cible. Ressaisissez-le après une mise à jour ou videz le champ pour le supprimer. La publication automatique requiert l’interrupteur du projet et une approbation locale pour un dossier vide, avec approbation séparée pour Stable. Utilisez une compilation release avec le filtre de débogage activé afin d’exclure les fichiers PDB. En mode batch, configurez le même chemin absolu et appelez `TingPostBuildHook.BuildAndPublish(options)` pour attendre la réussite. Pour réessayer, utilisez l’envoi d’un dossier existant.
- Publiez uniquement depuis un dossier dédié à une compilation Windows ou Linux x64. macOS sera disponible prochainement. Vérifiez tous les fichiers, y compris les fichiers cachés. Supprimez le code source, `.git`, les fichiers `.env` et les clés. Utilisez des chemins ASCII imprimables uniques jusqu’à 240 caractères, sans liens. L’analyse autorise jusqu’à 150 GB et 10 000 entrées dossiers inclus. Le forfait et le manifeste signé peuvent imposer des limites inférieures. Les noms et notes admettent respectivement 120 et 2 000 unités UTF-16.
- Après une interruption, vérifiez le brouillon dans Studio ou la CLI. Réessayez avec des fichiers, un jeu, une cible, un canal et des métadonnées identiques. Les fichiers vérifiés peuvent être réutilisés. Les fichiers incomplets redémarrent à l’expiration des autorisations. Une annulation locale ne retire pas une version publiée. L’incrémentation du correctif est facultative après succès.

## Polski

Rozpakuj archiwum ZIP, dodaj package.json z dysku w Package Manager i otwórz powyższe menu. Wybierz język, UUID gry, kanał test oraz cel. Wklej dedykowany token i wybierz pusty folder kompilacji. Kanał stable aktualizuje wersję publiczną dla graczy.

- EditorPrefs przechowuje tokeny lokalnie bez szyfrowania dla każdego projektu, serwera, gry, kanału i celu. Po aktualizacji wprowadź token ponownie lub wyczyść pole, aby go usunąć. Automatyczna publikacja wymaga włączenia opcji projektu oraz lokalnej zgody na pusty folder, a dla Stable osobnej zgody. Użyj kompilacji release z filtrem debugowania wykluczającym pliki PDB. W trybie wsadowym skonfiguruj tę samą ścieżkę bezwzględną i wywołaj `TingPostBuildHook.BuildAndPublish(options)`, aby edytor poczekał na zakończenie. Aby ponowić, prześlij istniejący folder.
- Publikuj wyłącznie z dedykowanego folderu kompilacji Windows lub Linux x64. Wsparcie dla macOS pojawi się wkrótce. Sprawdź wszystkie pliki, także ukryte. Usuń kod źródłowy, `.git`, pliki `.env` oraz klucze. Używaj unikalnych ścieżek z drukowalnych znaków ASCII do 240 znaków, bez dowiązań. Skanowanie dopuszcza do 150 GB i 10 000 pozycji łącznie z folderami. Plan oraz podpisany manifest mogą obniżać te limity. Nazwa i opis obsługują odpowiednio 120 i 2 000 jednostek UTF-16.
- Po przerwaniu sprawdź szkic w Studio lub CLI. Ponów z identycznymi plikami, grą, celem, kanałem i metadanymi. Zweryfikowane pliki mogą zostać ponownie użyte. Nieukończone pliki zostaną wysłane ponownie po wygaśnięciu uprawnień. Lokalne anulowanie nie wycofuje opublikowanego wydania. Po sukcesie można automatycznie zwiększyć numer poprawki.
