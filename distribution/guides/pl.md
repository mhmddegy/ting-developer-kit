# Ting Distribution SDK · Aktualizacje gry we własnym launcherze

[README](../README.md) · [Ting.gg](https://ting.gg/pl/distribution-sdk) · [Pobierz SDK](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

Zachowaj swój interfejs i połącz go z Ting Cloud. Program aktualizujący weryfikuje podpisane wydania i pobiera w całości tylko brakujące lub zmienione pliki. Kod źródłowy SDK jest bezpłatny. Hosting kompilacji, publikacja, promocja i przywracanie wydań wymagają płatnego planu.

## Wyeksportuj zaufaną konfigurację

W Ting Studio otwórz projektant launchera i wybierz eksport. Wybierz Windows x64 lub Linux x64 i wyeksportuj surowy JSON jako `Ting.Config.json`. Dla systemu Linux możesz też pobrać konfigurację bezpośrednio. Dołącz właściwy plik i program aktualizujący do zaufanego pakietu launchera.

Użyj ścieżek bezwzględnych. Przy pierwszej instalacji folder nadrzędny musi istnieć, a podfolder gry nie może jeszcze istnieć. Umieść program aktualizujący i konfigurację poza folderem gry. Uruchom program jako proces z oddzielnymi argumentami.

Potrzebujesz aktywnego wydania Stable dla wybranej platformy. Umieść pobrany program i odpowiednią konfigurację w nowym folderze `launcher` w katalogu `Orbit`. Przed zmianą nazwy lub uruchomieniem sprawdź podpis pobranego programu. Jeśli weryfikacja się nie powiedzie, przerwij pracę. Dostosuj ścieżki i wykonaj polecenia dla swojego systemu. Nigdy nie przekazuj graczom kluczy publikacji ani tokenów Studio.

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale pl
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale pl
```

## Połącz przyciski z poleceniami

- `check` — Porównaj podpisane wydanie z kanału Stable z lokalną instalacją.
- `update` — Zainstaluj aktywne wydanie lub pobierz zmienione pliki. Wyświetlaj postęp w interfejsie.
- `repair` — Sprawdź sumy kontrolne i przywróć brakujące lub uszkodzone pliki.
- `launch` — Uruchom zweryfikowaną grę. Jeśli wymaga aktualizacji, wykonaj najpierw update.
- `news` — Pobierz wiadomości launchera w wybranym języku i wyświetl je jako zwykły tekst.

Użyj `keyId` i `publicKeyPem` z zaufanego pliku `Ting.Config.json`. Zdekoduj payload i signature z `base64url` i przed analizą zweryfikuj podpis `RSA-SHA256` na oryginalnych bajtach danych. Sprawdź `projectId`, kanał i platformę. Windows x64 pomija platform. Linux x64 zawiera "platform": "linux-x64".

## Publikuj z serwera kompilacji

Klucze publikacji do przesyłania przez CLI przechowuj na serwerze lub w CI. Promocja i przywracanie wymagają tokenu Studio z uprawnieniem `releases:activate`. Po otrzymaniu `202 approval_required` uzyskaj zgodę w Ting Studio i ponów żądanie z jednorazowym `approvalId`.

- Manifesty i pliki kanału Stable są publiczne nawet przy prywatnej stronie gry. Program aktualizujący korzysta z kanału Stable.
- Kanał Test wymaga sesji Studio. Właściciel i administratorzy mogą odczytać manifest. Tylko właściciel może pobierać pliki.
- Dla każdej platformy i każdego kanału przechowujemy aktywne wydanie i maksymalnie dwa poprzednie. Przywrócenie zmienia aktywne wydanie. Gracze otrzymają je przy następnej aktualizacji.
