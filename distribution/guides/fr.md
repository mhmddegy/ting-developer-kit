# Ting Distribution SDK · Des mises à jour pour votre propre lanceur

[README](../README.md) · [Ting.gg](https://ting.gg/fr/distribution-sdk) · [Télécharger le SDK](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

Conservez votre interface et connectez-la à Ting Cloud. Le programme de mise à jour vérifie les versions signées et télécharge en entier les seuls fichiers manquants ou modifiés. Le code source du SDK est gratuit. L’hébergement des builds, la publication, la promotion et le retour à une version antérieure nécessitent une offre payante.

## Exporter une configuration de confiance

Dans Ting Studio, ouvrez le concepteur de lanceur puis choisissez Exporter. Sélectionnez Windows x64 ou Linux x64 et exportez le JSON brut sous le nom `Ting.Config.json`. Pour Linux, vous pouvez aussi télécharger directement la configuration. Incluez le fichier correspondant et le programme de mise à jour dans le paquet de confiance de votre lanceur.

Utilisez des chemins absolus. À la première installation, le dossier parent doit exister et le sous-dossier du jeu ne doit pas encore exister. Gardez le programme de mise à jour et la configuration hors du dossier du jeu. Démarrez le processus avec des arguments séparés.

Préparez une version active sur Stable pour votre plateforme. Placez le programme téléchargé et sa configuration dans un nouveau dossier `launcher` sous `Orbit`. Vérifiez la signature du programme avant de le renommer ou de l’exécuter. Arrêtez-vous si la vérification échoue. Adaptez les chemins et exécutez les commandes de votre système. Ne distribuez jamais de clés de publication ni de jetons Studio aux joueurs.

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale fr
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale fr
```

## Relier les commandes

- `check` — Comparez la version signée du canal Stable à l’installation locale.
- `update` — Installez la version active ou téléchargez les fichiers modifiés. Affichez la progression dans votre interface.
- `repair` — Vérifiez les empreintes des fichiers locaux et restaurez les fichiers manquants ou endommagés.
- `launch` — Lancez le jeu vérifié. Si une mise à jour est requise, exécutez d’abord update.
- `news` — Chargez les actualités du lanceur dans la langue choisie et affichez-les en texte brut.

Utilisez `keyId` et `publicKeyPem` du fichier de confiance `Ting.Config.json`. Décodez payload et signature en `base64url` et vérifiez la signature `RSA-SHA256` des octets d’origine avant d’analyser le contenu. Contrôlez `projectId`, le canal et la plateforme. Windows x64 omet platform. Linux x64 inclut "platform": "linux-x64".

## Publier depuis le serveur de build

Conservez les clés de publication pour la CLI sur votre serveur ou dans la CI. Pour une promotion ou un retour en arrière, utilisez un jeton Studio doté du droit `releases:activate`. Si vous recevez `202 approval_required`, obtenez l’approbation dans Ting Studio puis relancez la requête avec l’`approvalId` à usage unique.

- Les manifestes et fichiers du canal Stable sont publics même si la page du jeu est privée. Le programme de mise à jour utilise Stable.
- Le canal Test nécessite une session Studio. Le propriétaire et les administrateurs peuvent consulter le manifeste. Seul le propriétaire peut télécharger les fichiers.
- Chaque plateforme et chaque canal conservent la version active et jusqu’à deux versions antérieures. Un retour en arrière change la version active. Les joueurs la reçoivent à la prochaine mise à jour.
