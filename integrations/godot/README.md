# Ting.gg Publisher · Godot 4.4.1 · GDScript / C#

`https://ting.gg` · `windows-x64` / `linux-x64`

## English

Copy `addons/ting_publisher` into your project and enable Ting.gg Publisher under Project Settings → Plugins. In the Ting.gg dock choose the game UUID, test channel and target before entering a scoped token. Select a dedicated export directory and publish. The stable channel updates players.

- EditorSettings stores tokens locally by project, game, channel and target. Other tools may read them. Reselect settings and re-enter tokens after upgrading. Keep .pck files and `data_*` folders with the .exe or .x86_64 executable (Linux also accepts no extension). For automatic publication use an empty matching folder, one architecture and a release export. Stable requires separate local approval. Godot’s end hook cannot confirm success, so verify exports manually before releasing to players.
- Publish a dedicated Windows or Linux x64 build only. macOS is coming soon. Check every file, including hidden files. Remove source, `.git`, `.env` files and keys. Use unique printable ASCII paths of up to 240 characters, without links. The scan allows up to 150 GB and 10,000 entries including folders. Plan and signed manifest limits may be lower. Names and notes allow 120 and 2,000 UTF-16 units respectively.
- After an interruption check the draft in Studio or the CLI. Retry with identical files, game, target, channel and metadata. Verified files may be reused. Unfinished files restart after active grants expire. Cancelling locally cannot undo a release. An optional patch increment follows success.

## Deutsch

Kopiere `addons/ting_publisher` ins Projekt und aktiviere Ting.gg Publisher unter Projekteinstellungen → Plugins. Wähle im Dock die Spiel-UUID, test und die Zielplattform. Gib das passende Token ein und veröffentliche aus einem eigenen Exportordner. stable aktualisiert die Version für Spieler.

- EditorSettings speichert Tokens lokal je Projekt, Spiel, Kanal und Ziel. Andere Werkzeuge können sie lesen. Nach Upgrades Einstellungen neu wählen und Tokens erneut eingeben. .pck und `data_*` neben der .exe oder .x86_64 lassen (Linux auch ohne Endung). Für die Automatik einen leeren, passenden Ordner, eine Architektur und einen Release-Export verwenden. Stable lokal separat freigeben. Die Abschlussmeldung von Godot bestätigt keinen Erfolg. Vor der Freigabe für Spieler den Export manuell prüfen.
- Nur einen eigenen Ausgabeordner für Windows oder Linux x64 veröffentlichen. macOS folgt später. Auch versteckte Dateien prüfen. Quellcode, `.git`, `.env`-Dateien und Schlüssel entfernen. Eindeutige Pfade mit bis zu 240 druckbaren ASCII-Zeichen ohne Verknüpfungen verwenden. Bis zu 150 GB und 10.000 Einträge einschließlich Ordner. Tarif und signiertes Manifest können diese Grenzen senken. Für Namen gelten 120 UTF-16-Einheiten, für Notizen 2.000.
- Nach einer Unterbrechung den Entwurf in Studio oder der CLI prüfen. Dateien, Spiel, Ziel, Kanal und Metadaten beibehalten. Geprüfte Dateien können wiederverwendet werden. Unfertige Dateien werden nach Ablauf der Freigaben komplett neu gesendet. Ein lokaler Abbruch macht eine Veröffentlichung nicht rückgängig. Nach Erfolg kann die Patchnummer automatisch steigen.

## Español

Copia `addons/ting_publisher` al proyecto y activa Ting.gg Publisher en Ajustes del proyecto → Plugins. En el panel indica el UUID del juego, test y la plataforma antes de introducir el token correspondiente. Publica desde una carpeta exclusiva. stable actualiza la versión de los jugadores.

- EditorSettings guarda los tokens localmente por proyecto, juego, canal y plataforma. Otras herramientas pueden leerlos. Tras actualizar vuelve a elegir los ajustes e introducir los tokens. Conserva .pck y `data_*` junto al ejecutable .exe o .x86_64 (Linux también admite archivos sin extensión). Para automatizar, usa la carpeta configurada vacía y exporta una sola arquitectura sin depuración. Stable requiere aprobación local adicional. El aviso final de Godot no confirma el éxito. Verifica la exportación antes de publicarla para jugadores.
- Publica únicamente desde una carpeta exclusiva para Windows o Linux x64. macOS llegará más adelante. Revisa también los archivos ocultos. Retira el código fuente, `.git`, archivos `.env` y claves. Usa rutas únicas de hasta 240 caracteres ASCII imprimibles, sin enlaces. Hasta 150 GB y 10 000 entradas, incluidas carpetas. El plan y el manifiesto firmado pueden reducir los límites. El nombre admite 120 unidades UTF-16 y las notas, 2000.
- Tras una interrupción, revisa el borrador en Studio o la CLI. Conserva archivos, juego, destino, canal y metadatos. Se pueden reutilizar archivos verificados. Los incompletos se vuelven a enviar enteros al caducar los permisos de carga. Cancelar localmente no revierte una publicación. Puedes incrementar el parche al finalizar con éxito.

## Italiano

Copia `addons/ting_publisher` nel progetto e abilita Ting.gg Publisher in Impostazioni progetto → Plugin. Nel pannello indica UUID del gioco, test e piattaforma prima di inserire il token dedicato. Pubblica da una cartella di esportazione dedicata. stable aggiorna la versione dei giocatori.

- EditorSettings salva i token in locale per progetto, gioco, canale e piattaforma. Altri strumenti possono leggerli. Dopo l’aggiornamento riseleziona le impostazioni e reinserisci i token. Mantieni .pck e `data_*` accanto al file .exe o .x86_64 (Linux accetta anche file senza estensione). Per automatizzare usa la cartella configurata vuota ed esporta una sola architettura senza debug. Stable richiede un consenso locale separato. Godot non conferma il successo al termine. Verifica manualmente l’esportazione prima del rilascio ai giocatori.
- Pubblica solo da una cartella dedicata a Windows o Linux x64. Il supporto per macOS arriverà in seguito. Controlla anche i file nascosti. Rimuovi sorgenti, `.git`, file `.env` e chiavi. Usa percorsi univoci fino a 240 caratteri ASCII stampabili, senza collegamenti. Fino a 150 GB e 10.000 elementi, cartelle incluse. Piano e manifesto firmato possono ridurre questi limiti. Il nome consente 120 unità UTF-16, le note 2.000.
- Dopo un’interruzione controlla la bozza in Studio o nella CLI. Riprova con gli stessi file, gioco, destinazione, canale e metadati. I file verificati possono essere riutilizzati. Quelli incompleti vengono ritrasmessi per intero alla scadenza delle autorizzazioni. Annullare in locale non ritira una pubblicazione. Puoi incrementare la patch dopo il successo.

## العربية

انسخ `addons/ting_publisher` إلى المشروع وفعّل Ting.gg Publisher من إعدادات المشروع ضمن الإضافات. اختر معرّف اللعبة UUID وقناة test والمنصة ثم أدخل رمز النشر المخصص. انشر من مجلد تصدير مخصص. تحدّث قناة stable نسخة اللاعبين.

- يحفظ EditorSettings الرموز محليًا حسب المشروع واللعبة والقناة والمنصة وقد تقرؤها أدوات أخرى. بعد الترقية أعد اختيار الإعدادات وإدخال الرموز. احتفظ بملفات ‎.pck ومجلدات ‎`data_*` بجانب الملف ‎.exe أو ‎.x86_64 (يقبل Linux أيضًا ملفًا بلا امتداد). للنشر التلقائي استخدم المجلد المحدد فارغًا وصدّر معمارية واحدة دون تصحيح. تتطلب Stable موافقة محلية مستقلة. لا يؤكد إشعار انتهاء التصدير في Godot نجاحه، لذا تحقّق منه يدويًا قبل إتاحته للاعبين.
- انشر من مجلد مخصص لإصدار Windows أو Linux بمعمارية x64 فقط. يتوفر دعم macOS لاحقًا. راجع الملفات المخفية أيضًا وأزل الشفرة المصدرية و‎`.git` وملفات ‎`.env` والمفاتيح. استخدم مسارات فريدة من 240 حرف ASCII قابلًا للطباعة كحد أقصى، دون روابط. الحد الأقصى 150 غيغابايت و10,000 عنصر بما فيها المجلدات. قد تفرض الخطة وملف البيان الموقّع حدودًا أقل. حدّ الاسم 120 وحدة UTF-16 والملاحظات 2000 وحدة.
- عند الانقطاع راجع المسودة في Studio أو CLI. أعد المحاولة بالملفات واللعبة والمنصة والقناة والبيانات نفسها. يمكن إعادة استخدام الملفات التي تم التحقق منها. تُرسل الملفات الناقصة كاملة عند انتهاء أذونات الرفع. الإلغاء المحلي لا يسحب إصدارًا منشورًا. يمكنك زيادة رقم التصحيح بعد النجاح.

## 中文

将 `addons/ting_publisher` 复制到项目，在项目设置的插件页面启用 Ting.gg Publisher。在面板中选择游戏 UUID、test 渠道和目标平台，再输入对应令牌。从专用导出目录发布。stable 会更新玩家使用的版本。

- EditorSettings 按项目、游戏、频道和目标在本机保存令牌，其他工具可能读取。升级后请重新选择设置并输入令牌。将 .pck 和 `data_*` 目录与 .exe 或 .x86_64 放在一起（Linux 也支持无扩展名）。自动发布要求指定目录为空，且只导出单一架构的非调试版本。Stable 需单独在本机批准。Godot 的结束回调无法确认成功，面向玩家发布前请手动验证导出结果。
- 仅从专用目录发布 Windows 或 Linux x64 版本。macOS 支持即将推出。检查所有文件，包括隐藏文件。移除源代码、`.git`、`.env` 文件和密钥。路径必须唯一，最多 240 个可打印 ASCII 字符，不得包含链接。 上限为 150 GB 和 10,000 个条目（含目录）。套餐和签名清单可能限制实际容量。名称和说明分别限 120 和 2,000 个 UTF-16 代码单元。
- 中断后在 Studio 或 CLI 中检查草稿。使用相同的文件、游戏、目标、频道和元数据重试。已验证的文件可复用，未完成的文件会在上传授权过期后完整重传。本地取消无法撤回已发布的版本。可选择在成功后递增修订号。

## 日本語

`addons/ting_publisher` をプロジェクトにコピーし、プロジェクト設定のプラグインで Ting.gg Publisher を有効にします。ドックでゲーム UUID、test チャンネル、対象環境を選び、専用トークンを入力します。専用の出力フォルダーから公開してください。stable はプレイヤー向けの更新です。

- EditorSettings はプロジェクト、ゲーム、チャンネル、対象ごとにトークンをローカル保存し、他のツールからも読み取れる場合があります。更新後は再設定してトークンを再入力します。.pck と `data_*` は .exe または .x86_64 と同じ場所に置きます（Linux は拡張子なしも可）。自動公開では指定の空フォルダーに単一アーキテクチャのリリース版を書き出します。Stable は別途ローカル承認が必要です。Godot の終了通知は成功を保証しないため、プレイヤーへの公開前に手動で確認してください。
- Windows または Linux の x64 ビルド専用フォルダーから公開します。macOS は今後対応予定です。隠しファイルも確認し、ソース、`.git`、`.env` ファイル、鍵を除いてください。重複しない 240 文字以内の印字可能な ASCII パスを使い、リンクは含めません。 上限は 150 GB、フォルダーを含めて 10,000 項目です。プランや署名付きマニフェストにより上限が下がる場合があります。名前は 120、ノートは 2,000 UTF-16 コード単位までです。
- 中断後は Studio または CLI で下書きを確認し、同じファイル、ゲーム、対象、チャンネル、メタデータで再試行してください。検証済みファイルは再利用でき、未完了のファイルはアップロード許可の期限後に全体を再送します。手元で中止しても公開は取り消せません。成功時にパッチ番号を自動で増やせます。

## 한국어

`addons/ting_publisher`를 프로젝트에 복사하고 프로젝트 설정 → 플러그인에서 Ting.gg Publisher를 활성화하세요. 패널에서 게임 UUID, test 채널, 대상 플랫폼을 선택한 뒤 전용 토큰을 입력하세요. 전용 내보내기 폴더에서 게시하세요. stable은 플레이어의 버전을 업데이트합니다.

- EditorSettings는 프로젝트, 게임, 채널 및 대상별 토큰을 로컬에 저장하며 다른 도구에서 읽을 수 있습니다. 업그레이드 후 설정을 다시 선택하고 토큰을 입력하세요. .pck 파일과 `data_*` 폴더는 .exe 또는 .x86_64 옆에 두세요. Linux는 확장자 없이도 가능합니다. 자동 게시 시 지정한 빈 폴더에 단일 아키텍처 릴리스 빌드를 내보내세요. Stable은 별도의 로컬 승인이 필요합니다. Godot 종료 알림은 성공 여부를 알려주지 않으므로 플레이어에게 배포하기 전에 직접 확인하세요.
- Windows 또는 Linux x64 전용 빌드 폴더에서만 게시하세요. macOS는 추후 지원 예정입니다. 숨김 파일까지 확인해 소스 코드, `.git`, `.env` 파일과 키를 제외하세요. 중복되지 않는 인쇄 가능한 ASCII 경로를 최대 240자로 지정하고 링크는 제외하세요. 최대 150 GB와 폴더 포함 10,000개 항목을 허용합니다. 요금제와 서명된 매니페스트에 따라 한도가 낮아질 수 있습니다. 이름은 UTF-16 기준 120단위, 노트는 2,000단위까지입니다.
- 중단 후 Studio 또는 CLI에서 초안을 확인하세요. 파일, 게임, 대상, 채널과 메타데이터를 그대로 유지하고 재시도하세요. 검증된 파일은 재사용할 수 있고 미완료 파일은 업로드 권한이 만료되면 전부 다시 전송됩니다. 로컬에서 취소해도 게시된 버전은 철회되지 않습니다. 성공 시 패치 번호를 자동으로 올릴 수 있습니다.

## Français

Copiez `addons/ting_publisher` dans votre projet et activez Ting.gg Publisher dans Paramètres du projet → Extensions. Dans le panneau Ting.gg, choisissez l’UUID du jeu, le canal test et la cible avant de saisir le jeton dédié. Sélectionnez un dossier d’export dédié et publiez. Le canal stable met à jour les joueurs.

- EditorSettings stocke les jetons localement par projet, jeu, canal et cible ; d’autres outils peuvent les lire. Ressaisissez les paramètres et jetons après une mise à jour. Conservez les fichiers .pck et dossiers `data_*` à côté de l’exécutable .exe ou .x86_64 (Linux accepte aussi l’absence d’extension). Pour la publication automatique, utilisez un dossier vide dédié, une seule architecture et un export release. Stable requiert une approbation locale distincte. Le hook de fin Godot ne garantissant pas le succès, vérifiez l’export manuellement avant de publier.
- Publiez uniquement depuis un dossier dédié à une compilation Windows ou Linux x64. macOS sera disponible prochainement. Vérifiez tous les fichiers, y compris cachés. Supprimez le code source, `.git`, les fichiers `.env` et les clés. Utilisez des chemins ASCII imprimables uniques jusqu’à 240 caractères, sans liens. L’analyse autorise jusqu’à 150 GB et 10 000 entrées dossiers inclus. Les noms et notes admettent 120 et 2 000 unités UTF-16.
- Après une interruption, vérifiez le brouillon dans Studio ou la CLI et réessayez avec les mêmes fichiers, jeu, cible, canal et métadonnées. Une annulation locale ne retire pas une version publiée.

## Polski

Skopiuj `addons/ting_publisher` do projektu i włącz Ting.gg Publisher w Ustawienia projektu → Wtyczki. W panelu Ting.gg wybierz UUID gry, kanał test oraz cel przed wpisaniem tokenu. Wybierz dedykowany folder eksportu i opublikuj. Kanał stable aktualizuje wersję dla graczy.

- EditorSettings zapisuje tokeny lokalnie dla projektu, gry, kanału i celu; inne narzędzia mogą je odczytać. Po aktualizacji wybierz ustawienia i wprowadź tokeny ponownie. Zachowaj pliki .pck i foldery `data_*` obok pliku .exe lub .x86_64 (Linux akceptuje też pliki bez rozszerzenia). Dla automatycznej publikacji użyj pustego dedykowanego folderu, jednej architektury i eksportu release. Stable wymaga osobnej lokalnej zgody. Zdarzenie zakończenia w Godot nie potwierdza sukcesu, dlatego sprawdź eksport ręcznie przed udostępnieniem graczom.
- Publikuj wyłącznie z dedykowanego folderu kompilacji Windows lub Linux x64. Wsparcie dla macOS pojawi się wkrótce. Sprawdź wszystkie pliki, także ukryte. Usuń kod źródłowy, `.git`, pliki `.env` i klucze. Używaj unikalnych ścieżek ASCII do 240 znaków bez dowiązań. Skanowanie obsługuje do 150 GB i 10 000 pozycji łącznie z folderami. Nazwa i opis obsługują 120 oraz 2 000 jednostek UTF-16.
- Po przerwaniu sprawdź szkic w Studio lub CLI i ponów z identycznymi plikami, grą, celem, kanałem i metadanymi. Lokalne anulowanie nie wycofuje opublikowanego wydania.
