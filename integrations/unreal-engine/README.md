# Ting.gg Publisher · Unreal Engine 5

`https://ting.gg` · `TING_LOCALE` → `en` / `de` / `es` / `it` / `ar` / `zh` / `ja` / `ko` / `fr` / `pl`

`{version}` · `{platform}` · `{date}` · `{channel}`

## English

[Guide](https://ting.gg/en/integrations/unreal-engine). Extract to `Plugins/TingPublisher/` in the project. Regenerate project files and build the Editor target. Open **Window → Ting.gg Publisher**. Set the game UUID and test channel before entering a scoped token. Package separately, then select the dedicated output directory, relative executable and target. Review all files and confirm. Stable updates the public release.

- EditorPerProjectUserSettings stores the token in plain text. Keep Saved/Config out of version control. Re-enter a scoped token when changing game or channel. Choose Win64 or Linux. For scripts verify the binary they launch. The panel uses the editor language unless you set TING_LOCALE before startup. Confirm manually or use the CLI for automation. Run `Ting.Publisher.Contracts` before distribution. Check the draft ID in the log for the selected game, channel and platform. Keep resolved template dates unchanged for retries.
- Publish a dedicated Windows or Linux x64 build only. macOS is coming soon. Check every file, including hidden files. Remove source, `.git`, `.env` files and keys. Use unique printable ASCII paths of up to 240 characters, without links. The scan allows up to 150 GB and 10,000 entries including folders. Plan and signed manifest limits may be lower. Names and notes allow 120 and 2,000 UTF-16 units respectively.
- After an interruption check the draft in Studio or the CLI. Retry with identical files, game, target, channel and metadata. Verified files may be reused. Unfinished files restart after active grants expire. Cancelling locally cannot undo a release. An optional patch increment follows success.

## Deutsch

[Anleitung](https://ting.gg/de/integrations/unreal-engine). In `Plugins/TingPublisher/` entpacken, Projektdateien neu generieren und den Editor kompilieren. Unter Fenster → Ting.gg Publisher zuerst Spiel-UUID und test wählen, dann das Token eingeben. Separat paketieren, nur den Paketordner, relativen Programmpfad und Plattform wählen und bestätigen. Stable ändert die öffentliche Version.

- EditorPerProjectUserSettings speichert das Token im Klartext. Saved/Config aus der Versionsverwaltung ausschließen. Bei Spiel- oder Kanalwechsel passendes Token neu eingeben. Win64 oder Linux wählen. Bei Skripten das gestartete Programm prüfen. Für eine andere Sprache als die des Editors TING_LOCALE vor dem Start setzen. Manuell bestätigen oder per CLI automatisieren. Vor der Verteilung `Ting.Publisher.Contracts` ausführen. Entwurfs-ID für Spiel, Kanal und Plattform im Protokoll prüfen. Bei Wiederholung das aufgelöste Vorlagendatum beibehalten.
- Nur einen eigenen Ausgabeordner für Windows oder Linux x64 veröffentlichen. macOS folgt später. Auch versteckte Dateien prüfen. Quellcode, `.git`, `.env`-Dateien und Schlüssel entfernen. Eindeutige Pfade mit bis zu 240 druckbaren ASCII-Zeichen ohne Verknüpfungen verwenden. Bis zu 150 GB und 10.000 Einträge einschließlich Ordner. Tarif und signiertes Manifest können diese Grenzen senken. Für Namen gelten 120 UTF-16-Einheiten, für Notizen 2.000.
- Nach einer Unterbrechung den Entwurf in Studio oder der CLI prüfen. Dateien, Spiel, Ziel, Kanal und Metadaten beibehalten. Geprüfte Dateien können wiederverwendet werden. Unfertige Dateien werden nach Ablauf der Freigaben komplett neu gesendet. Ein lokaler Abbruch macht eine Veröffentlichung nicht rückgängig. Nach Erfolg kann die Patchnummer automatisch steigen.

## Español

[Guía](https://ting.gg/es/integrations/unreal-engine). Extrae en `Plugins/TingPublisher/`, regenera el proyecto y compila el Editor. En Ventana → Ting.gg Publisher selecciona el UUID del juego y test antes de introducir el token. Empaqueta por separado. Revisa la carpeta exclusiva, el ejecutable relativo y el destino antes de confirmar. Stable cambia la versión pública.

- EditorPerProjectUserSettings guarda el token sin cifrar. Excluye Saved/Config del control de versiones. Cambia el token al cambiar de juego o canal. Selecciona Win64 o Linux. Si usas un script, verifica el binario que inicia. Define TING_LOCALE antes de iniciar para cambiar el idioma del editor en el panel. Confirma manualmente o automatiza con la CLI. Ejecuta `Ting.Publisher.Contracts` antes de distribuir. Consulta el ID del borrador para el juego, canal y plataforma en el registro. Mantén la fecha generada por la plantilla al reintentar.
- Publica únicamente desde una carpeta exclusiva para Windows o Linux x64. macOS llegará más adelante. Revisa también los archivos ocultos. Retira el código fuente, `.git`, archivos `.env` y claves. Usa rutas únicas de hasta 240 caracteres ASCII imprimibles, sin enlaces. Hasta 150 GB y 10 000 entradas, incluidas carpetas. El plan y el manifiesto firmado pueden reducir los límites. El nombre admite 120 unidades UTF-16 y las notas, 2000.
- Tras una interrupción, revisa el borrador en Studio o la CLI. Conserva archivos, juego, destino, canal y metadatos. Se pueden reutilizar archivos verificados. Los incompletos se vuelven a enviar enteros al caducar los permisos de carga. Cancelar localmente no revierte una publicación. Puedes incrementar el parche al finalizar con éxito.

## Italiano

[Guida](https://ting.gg/it/integrations/unreal-engine). Estrai in `Plugins/TingPublisher/`, rigenera il progetto e compila l’Editor. In Finestra → Ting.gg Publisher imposta UUID del gioco e test prima del token. Crea il pacchetto separatamente. Verifica cartella dedicata, eseguibile relativo e destinazione prima di confermare. Stable aggiorna la versione pubblica.

- EditorPerProjectUserSettings salva il token in chiaro. Escludi Saved/Config dal controllo di versione. Reinserisci il token se cambi gioco o canale. Scegli Win64 o Linux. Per gli script controlla il programma avviato. Il pannello usa la lingua dell’editor salvo impostazione di TING_LOCALE prima dell’avvio. Conferma manualmente o automatizza con la CLI. Esegui `Ting.Publisher.Contracts` prima di distribuire. Cerca nel registro l’ID della bozza per gioco, canale e piattaforma. Mantieni la data generata dal modello quando riprovi.
- Pubblica solo da una cartella dedicata a Windows o Linux x64. Il supporto per macOS arriverà in seguito. Controlla anche i file nascosti. Rimuovi sorgenti, `.git`, file `.env` e chiavi. Usa percorsi univoci fino a 240 caratteri ASCII stampabili, senza collegamenti. Fino a 150 GB e 10.000 elementi, cartelle incluse. Piano e manifesto firmato possono ridurre questi limiti. Il nome consente 120 unità UTF-16, le note 2.000.
- Dopo un’interruzione controlla la bozza in Studio o nella CLI. Riprova con gli stessi file, gioco, destinazione, canale e metadati. I file verificati possono essere riutilizzati. Quelli incompleti vengono ritrasmessi per intero alla scadenza delle autorizzazioni. Annullare in locale non ritira una pubblicazione. Puoi incrementare la patch dopo il successo.

## العربية

[الدليل](https://ting.gg/ar/integrations/unreal-engine). فك الملفات داخل `Plugins/TingPublisher/` وأعد إنشاء ملفات المشروع ثم ابنِ المحرر. من نافذة ← Ting.gg Publisher حدد معرّف اللعبة وقناة test قبل إدخال الرمز. أنشئ الحزمة بشكل منفصل ثم راجع المجلد المخصص والمسار النسبي للملف التنفيذي والمنصة قبل التأكيد. تغيّر stable النسخة المتاحة للاعبين.

- يحفظ EditorPerProjectUserSettings الرمز دون تشفير. استبعد Saved/Config من التحكم بالإصدارات وأدخل رمزًا مناسبًا عند تغيير اللعبة أو القناة. اختر Win64 أو Linux وتحقق من البرنامج الذي يشغله أي سكربت. تتبع اللوحة لغة المحرر ما لم تضبط TING_LOCALE قبل التشغيل. أكّد يدويًا أو استخدم CLI للأتمتة. شغّل ‎`Ting.Publisher.Contracts` قبل التوزيع. راجع معرّف المسودة في سجل اللعبة والقناة والمنصة المحددة واحتفظ بالتاريخ الناتج عن القالب عند إعادة المحاولة.
- انشر من مجلد مخصص لإصدار Windows أو Linux بمعمارية x64 فقط. يتوفر دعم macOS لاحقًا. راجع الملفات المخفية أيضًا وأزل الشفرة المصدرية و‎`.git` وملفات ‎`.env` والمفاتيح. استخدم مسارات فريدة من 240 حرف ASCII قابلًا للطباعة كحد أقصى، دون روابط. الحد الأقصى 150 غيغابايت و10,000 عنصر بما فيها المجلدات. قد تفرض الخطة وملف البيان الموقّع حدودًا أقل. حدّ الاسم 120 وحدة UTF-16 والملاحظات 2000 وحدة.
- عند الانقطاع راجع المسودة في Studio أو CLI. أعد المحاولة بالملفات واللعبة والمنصة والقناة والبيانات نفسها. يمكن إعادة استخدام الملفات التي تم التحقق منها. تُرسل الملفات الناقصة كاملة عند انتهاء أذونات الرفع. الإلغاء المحلي لا يسحب إصدارًا منشورًا. يمكنك زيادة رقم التصحيح بعد النجاح.

## 中文

[指南](https://ting.gg/zh/integrations/unreal-engine)。解压到 `Plugins/TingPublisher/`，重新生成项目文件并编译编辑器。在窗口 → Ting.gg Publisher 中先选择游戏 UUID 和 test 频道，再输入令牌。单独打包，检查专用目录、可执行文件相对路径和目标平台后确认。stable 会更新正式版本。

- EditorPerProjectUserSettings 以明文保存令牌。请从版本控制中排除 Saved/Config。更换游戏或频道后重新输入对应令牌。选择 Win64 或 Linux。使用脚本时请检查它启动的程序。面板默认使用编辑器语言，可在启动前设置 TING_LOCALE。请手动确认，自动化任务请用 CLI。分发前运行 `Ting.Publisher.Contracts`。在日志中查看所选游戏、频道和平台的草稿 ID。重试时保持模板生成的日期不变。
- 仅从专用目录发布 Windows 或 Linux x64 版本。macOS 支持即将推出。检查所有文件，包括隐藏文件。移除源代码、`.git`、`.env` 文件和密钥。路径必须唯一，最多 240 个可打印 ASCII 字符，不得包含链接。 上限为 150 GB 和 10,000 个条目（含目录）。套餐和签名清单可能限制实际容量。名称和说明分别限 120 和 2,000 个 UTF-16 代码单元。
- 中断后在 Studio 或 CLI 中检查草稿。使用相同的文件、游戏、目标、频道和元数据重试。已验证的文件可复用，未完成的文件会在上传授权过期后完整重传。本地取消无法撤回已发布的版本。可选择在成功后递增修订号。

## 日本語

[ガイド](https://ting.gg/ja/integrations/unreal-engine)。`Plugins/TingPublisher/` に展開し、プロジェクトファイルを再生成してエディターをビルド。ウィンドウ → Ting.gg Publisher でゲーム UUID と test を選んでからトークンを入力します。別途パッケージ化し、専用フォルダー、実行ファイルの相対パス、対象環境を確認して公開します。stable は本番を更新します。

- EditorPerProjectUserSettings はトークンを平文で保存します。Saved/Config をバージョン管理から除外し、ゲームやチャンネルを変えたら対応するトークンを再入力します。Win64 または Linux を選択し、スクリプトでは起動先も確認します。既定はエディターの言語です。変更には起動前に TING_LOCALE を設定します。手動で確認し、自動化には CLI を使います。配布前に `Ting.Publisher.Contracts` を実行してください。選択したゲーム、チャンネル、対象の下書き ID をログで確認し、再試行時はテンプレートの展開後の日付を維持します。
- Windows または Linux の x64 ビルド専用フォルダーから公開します。macOS は今後対応予定です。隠しファイルも確認し、ソース、`.git`、`.env` ファイル、鍵を除いてください。重複しない 240 文字以内の印字可能な ASCII パスを使い、リンクは含めません。 上限は 150 GB、フォルダーを含めて 10,000 項目です。プランや署名付きマニフェストにより上限が下がる場合があります。名前は 120、ノートは 2,000 UTF-16 コード単位までです。
- 中断後は Studio または CLI で下書きを確認し、同じファイル、ゲーム、対象、チャンネル、メタデータで再試行してください。検証済みファイルは再利用でき、未完了のファイルはアップロード許可の期限後に全体を再送します。手元で中止しても公開は取り消せません。成功時にパッチ番号を自動で増やせます。

## 한국어

[가이드](https://ting.gg/ko/integrations/unreal-engine). `Plugins/TingPublisher/`에 압축을 풀고 프로젝트 파일을 다시 생성한 후 에디터를 빌드하세요. 창 → Ting.gg Publisher에서 게임 UUID와 test 채널을 선택하고 토큰을 입력하세요. 별도로 패키징한 후 전용 폴더, 실행 파일 상대 경로와 대상 플랫폼을 확인하고 게시하세요. stable은 라이브 버전을 변경합니다.

- EditorPerProjectUserSettings는 토큰을 평문으로 저장합니다. Saved/Config를 버전 관리에서 제외하고 게임이나 채널 변경 시 해당 토큰을 다시 입력하세요. Win64 또는 Linux를 선택하고 스크립트가 실행하는 프로그램도 확인하세요. 패널은 에디터 언어를 따르며 시작 전 TING_LOCALE로 변경할 수 있습니다. 수동으로 확인하거나 CLI로 자동화하세요. 배포 전 `Ting.Publisher.Contracts`를 실행하세요. 로그에서 선택한 게임, 채널 및 플랫폼의 초안 ID를 확인하고 재시도 시 템플릿에 적용된 날짜를 유지하세요.
- Windows 또는 Linux x64 전용 빌드 폴더에서만 게시하세요. macOS는 추후 지원 예정입니다. 숨김 파일까지 확인해 소스 코드, `.git`, `.env` 파일과 키를 제외하세요. 중복되지 않는 인쇄 가능한 ASCII 경로를 최대 240자로 지정하고 링크는 제외하세요. 최대 150 GB와 폴더 포함 10,000개 항목을 허용합니다. 요금제와 서명된 매니페스트에 따라 한도가 낮아질 수 있습니다. 이름은 UTF-16 기준 120단위, 노트는 2,000단위까지입니다.
- 중단 후 Studio 또는 CLI에서 초안을 확인하세요. 파일, 게임, 대상, 채널과 메타데이터를 그대로 유지하고 재시도하세요. 검증된 파일은 재사용할 수 있고 미완료 파일은 업로드 권한이 만료되면 전부 다시 전송됩니다. 로컬에서 취소해도 게시된 버전은 철회되지 않습니다. 성공 시 패치 번호를 자동으로 올릴 수 있습니다.

## Français

[Guide](https://ting.gg/fr/integrations/unreal-engine). Extrayez dans `Plugins/TingPublisher/` du projet, régénérez les fichiers projet et compilez la cible Editor. Ouvrez **Window → Ting.gg Publisher**. Définissez l’UUID du jeu et le canal test avant de saisir le jeton. Créez le paquet séparément, puis vérifiez le dossier dédié, l’exécutable relatif et la cible avant de confirmer. Stable met à jour la version publique.

- EditorPerProjectUserSettings stocke le jeton en clair. Excluez Saved/Config du contrôle de version et ressaisissez le jeton lors d’un changement de jeu ou de canal. Choisissez Win64 ou Linux et vérifiez le binaire lancé par tout script. Le panneau suit la langue de l’éditeur sauf si TING_LOCALE est défini avant le démarrage. Confirmez manuellement ou automatisez via la CLI. Exécutez `Ting.Publisher.Contracts` avant distribution. Vérifiez l’ID du brouillon dans le journal et conservez la date résolue lors des nouvelles tentatives.
- Publiez uniquement depuis un dossier dédié à une compilation Windows ou Linux x64. macOS sera disponible prochainement. Vérifiez tous les fichiers, y compris cachés. Supprimez les sources, `.git`, les fichiers `.env` et les clés. Utilisez des chemins ASCII imprimables uniques jusqu’à 240 caractères, sans liens. L’analyse autorise jusqu’à 150 GB et 10 000 entrées dossiers inclus. Les noms et notes admettent 120 et 2 000 unités UTF-16.
- Après une interruption, vérifiez le brouillon dans Studio ou la CLI et réessayez avec les mêmes fichiers, jeu, cible, canal et métadonnées. Les fichiers vérifiés peuvent être réutilisés. Une annulation locale ne retire pas une version publiée.

## Polski

[Przewodnik](https://ting.gg/pl/integrations/unreal-engine). Rozpakuj do `Plugins/TingPublisher/` w projekcie, wygeneruj ponownie pliki projektu i skompiluj cel Editor. Otwórz **Window → Ting.gg Publisher**. Ustaw UUID gry i kanał test przed wpisaniem tokenu. Spakuj grę osobno, a następnie wskaż dedykowany folder, ścieżkę względną pliku wykonywalnego oraz cel przed potwierdzeniem. Kanał stable aktualizuje wersję publiczną.

- EditorPerProjectUserSettings zapisuje token otwartym tekstem. Wyklucz Saved/Config z kontroli wersji i wpisz właściwy token przy zmianie gry lub kanału. Wybierz Win64 lub Linux i zweryfikuj plik uruchamiany przez skrypty. Panel używa języka edytora, chyba że ustawisz TING_LOCALE przed uruchomieniem. Potwierdzaj ręcznie lub zautomatyzuj przez CLI. Przed dystrybucją uruchom `Ting.Publisher.Contracts`. Sprawdź identyfikator szkicu w dzienniku i zachowaj wygenerowaną datę przy ponownych próbach.
- Publikuj wyłącznie z dedykowanego folderu kompilacji Windows lub Linux x64. Wsparcie dla macOS pojawi się wkrótce. Sprawdź wszystkie pliki, także ukryte. Usuń kod źródłowy, `.git`, pliki `.env` i klucze. Używaj unikalnych ścieżek ASCII do 240 znaków bez dowiązań. Skanowanie obsługuje do 150 GB i 10 000 pozycji łącznie z folderami. Nazwa i opis obsługują 120 oraz 2 000 jednostek UTF-16.
- Po przerwaniu sprawdź szkic w Studio lub CLI i ponów z identycznymi plikami, grą, celem, kanałem i metadanymi. Zweryfikowane pliki mogą zostać ponownie użyte. Lokalne anulowanie nie wycofuje wydania.
