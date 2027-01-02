# Ting Distribution SDK · Spielupdates für deinen eigenen Launcher

[README](../README.md) · [Ting.gg](https://ting.gg/de/distribution-sdk) · [SDK herunterladen](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

Verbinde deine Oberfläche mit der Ting Cloud. Der Updater prüft signierte Releases und lädt nur fehlende oder geänderte Dateien jeweils vollständig herunter. Der SDK-Quellcode ist kostenlos. Für Build-Hosting, Veröffentlichung, Kanalwechsel und Rollback brauchst du einen kostenpflichtigen Tarif.

## Vertrauenswürdige Konfiguration exportieren

Öffne in Ting Studio den Launcher-Designer → Export. Wähle Windows x64 oder Linux x64 und exportiere die JSON-Rohdaten als `Ting.Config.json`. Für Linux gibt es auch einen direkten Download der Konfiguration. Liefere die passende Datei und den Updater mit deinem vertrauenswürdigen Launcher-Paket aus.

Nutze absolute Pfade. Bei der ersten Installation muss der übergeordnete Ordner existieren. Der Spielunterordner darf noch nicht existieren. Lege Updater und Konfiguration außerhalb des Spielordners ab. Starte den Updater als Prozess mit getrennten Argumenten.

Du brauchst ein aktives Stable-Release für deine Plattform. Lege den passenden Download und die Konfiguration in einem neuen Ordner `launcher` unter `Orbit` ab. Prüfe vor dem Umbenennen oder Starten die Signatur des Updaters. Brich bei einem Fehler ab. Passe die Pfade an und führe die Befehle für deine Plattform aus. Gib niemals Veröffentlichungsschlüssel oder Studio-Token an Spieler weiter.

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale de
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale de
```

## Bedienelemente verbinden

- `check` — Vergleiche das signierte Stable-Release mit der lokalen Installation.
- `update` — Installiere das aktive Release oder lade geänderte Dateien. Zeige den Fortschritt in deiner Oberfläche an.
- `repair` — Prüfe lokale Dateihashes und stelle fehlende oder beschädigte Dateien wieder her.
- `launch` — Starte das geprüfte Spiel. Ist ein Update nötig, führe zuerst update aus.
- `news` — Lade lokalisierte Launcher-News und zeige sie als reinen Text an.

Nutze `keyId` und `publicKeyPem` aus der vertrauenswürdigen `Ting.Config.json`. Dekodiere payload und signature aus `base64url` und prüfe vor dem Parsen die `RSA-SHA256`-Signatur der ursprünglichen Payload-Bytes. Gleiche `projectId`, Kanal und Plattform ab. Bei Windows x64 fehlt platform. Linux x64 enthält "platform": "linux-x64".

## Über den Build-Server veröffentlichen

Speichere Veröffentlichungsschlüssel für CLI-Uploads auf dem Server oder in der CI. Nutze für Kanalwechsel und Rollback ein Studio-Token mit `releases:activate`. Hole bei `202 approval_required` die Freigabe in Ting Studio ein und wiederhole die Anfrage mit der einmaligen `approvalId`.

- Stable-Manifeste und -Dateien sind auch bei privater Spielseite öffentlich. Der Updater nutzt Stable.
- Test erfordert eine Studio-Sitzung. Eigentümer und Administratoren können das Manifest lesen. Nur der Eigentümer kann Dateien herunterladen.
- Pro Plattform und Kanal bleiben das aktive Release und bis zu zwei Vorgänger erhalten. Ein Rollback wechselt das aktive Release. Spieler erhalten es beim nächsten Update.
