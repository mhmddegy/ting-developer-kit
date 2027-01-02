# Ting Distribution SDK · Aggiornamenti di gioco per il tuo launcher

[README](../README.md) · [Ting.gg](https://ting.gg/it/distribution-sdk) · [Scarica l’SDK](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

Mantieni la tua interfaccia e collegala a Ting Cloud. Il programma di aggiornamento verifica le versioni firmate e scarica per intero solo i file mancanti o modificati. Il codice sorgente dell’SDK è gratuito. Hosting delle build, pubblicazione, promozione e ripristino richiedono un piano a pagamento.

## Esporta una configurazione attendibile

In Ting Studio apri il designer del launcher → Esporta. Seleziona Windows x64 o Linux x64 ed esporta il JSON grezzo come `Ting.Config.json`. Per Linux puoi anche scaricare direttamente la configurazione. Includi il file corretto e il programma di aggiornamento nel pacchetto attendibile del launcher.

Usa percorsi assoluti. Alla prima installazione, la cartella superiore deve esistere e la sottocartella del gioco non deve ancora esistere. Tieni il programma di aggiornamento e la configurazione fuori dalla cartella del gioco. Avvia il processo con argomenti separati.

Serve una versione attiva di Stable per la tua piattaforma. Salva il programma scaricato e la configurazione corrispondente in una nuova cartella `launcher` dentro `Orbit`. Verifica la firma del programma prima di rinominarlo o avviarlo. Se la verifica fallisce, fermati. Adatta i percorsi ed esegui i comandi per il tuo sistema. Non distribuire mai chiavi di pubblicazione o token di Studio ai giocatori.

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale it
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale it
```

## Collega i comandi

- `check` — Confronta la versione firmata di Stable con l’installazione locale.
- `update` — Installa la versione attiva o scarica i file modificati. Mostra i progressi nella tua interfaccia.
- `repair` — Verifica gli hash locali e ripristina i file mancanti o danneggiati.
- `launch` — Avvia il gioco verificato. Se occorre un aggiornamento, esegui prima update.
- `news` — Carica le notizie del launcher nella lingua scelta e mostrale come testo semplice.

Usa `keyId` e `publicKeyPem` del file attendibile `Ting.Config.json`. Decodifica payload e signature da `base64url` e verifica la firma `RSA-SHA256` sui byte originali del payload prima di analizzarlo. Controlla `projectId`, canale e piattaforma. Windows x64 omette platform. Linux x64 include "platform": "linux-x64".

## Pubblica dal server di build

Conserva le chiavi per i caricamenti CLI sul server o nella CI. Per promuovere o ripristinare versioni, usa un token di Studio con `releases:activate`. Se ricevi `202 approval_required`, ottieni l’approvazione in Ting Studio e ripeti la richiesta con l’`approvalId` monouso.

- I manifest e i file di Stable sono pubblici anche se la pagina del gioco è privata. Il programma di aggiornamento usa Stable.
- Test richiede una sessione di Studio. Il proprietario e gli amministratori possono leggere il manifest. Solo il proprietario può scaricare i file.
- Ogni piattaforma e canale conserva la versione attiva e fino a due precedenti. Il ripristino cambia la versione attiva. I giocatori la ricevono al prossimo aggiornamento.
