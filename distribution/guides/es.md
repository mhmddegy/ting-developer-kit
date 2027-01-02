# Ting Distribution SDK · Actualizaciones para tu propio lanzador

[README](../README.md) · [Ting.gg](https://ting.gg/es/distribution-sdk) · [Descargar SDK](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0)

Conserva tu interfaz y conéctala a Ting Cloud. El actualizador verifica las versiones firmadas y descarga solo los archivos que faltan o han cambiado, siempre completos. El código fuente del SDK es gratuito. Alojar compilaciones, publicar, promover versiones y revertir cambios requiere un plan de pago.

## Exporta una configuración de confianza

En Ting Studio, abre el diseñador del lanzador → Exportar. Elige Windows x64 o Linux x64 y exporta el JSON sin procesar como `Ting.Config.json`. En Linux también puedes descargar la configuración directamente. Distribuye el archivo correspondiente y el actualizador en el paquete de confianza de tu lanzador.

Usa rutas absolutas. En la primera instalación, la carpeta superior debe existir y la subcarpeta del juego aún no debe existir. Guarda el actualizador y la configuración fuera de la carpeta del juego. Ejecuta el actualizador como proceso con argumentos separados.

Necesitas una versión activa de Stable para tu plataforma. Coloca el actualizador descargado y la configuración correspondiente en una carpeta nueva `launcher` dentro de `Orbit`. Verifica la firma del binario antes de cambiarle el nombre o ejecutarlo. Detente si falla la verificación. Adapta las rutas y ejecuta los comandos de tu sistema. Nunca distribuyas claves de publicación ni tokens de Studio a los jugadores.

### Windows x64 · PowerShell

```powershell
Rename-Item -LiteralPath "C:\Orbit\launcher\ting-updater-windows-x64.exe" -NewName "ting-updater.exe" -ErrorAction Stop
& "C:\Orbit\launcher\ting-updater.exe" update `
  --config "C:\Orbit\launcher\Ting.Config.json" `
  --dir "C:\Orbit\game" `
  --locale es
```

### Linux x64 · Bash

```bash
mv -- "/home/player/Orbit/launcher/ting-updater-linux-x64" "/home/player/Orbit/launcher/ting-updater" &&
chmod +x "/home/player/Orbit/launcher/ting-updater" &&
"/home/player/Orbit/launcher/ting-updater" update \
  --config "/home/player/Orbit/launcher/Ting.Config.json" \
  --dir "/home/player/Orbit/game" \
  --locale es
```

## Conecta tus controles

- `check` — Compara la versión firmada de Stable con la instalación local.
- `update` — Instala la versión activa o descarga los archivos modificados. Muestra el progreso en tu interfaz.
- `repair` — Verifica los hashes locales y recupera los archivos dañados o que faltan.
- `launch` — Inicia el juego verificado. Si requiere una actualización, ejecuta primero update.
- `news` — Obtén las noticias del lanzador en tu idioma y muéstralas como texto sin formato.

Usa `keyId` y `publicKeyPem` del archivo de confianza `Ting.Config.json`. Decodifica payload y signature en `base64url` y verifica la firma `RSA-SHA256` de los bytes originales antes de interpretar el contenido. Comprueba `projectId`, canal y plataforma. Windows x64 omite platform. Linux x64 incluye "platform": "linux-x64".

## Publica desde tu servidor de compilación

Guarda las claves de publicación para la CLI en el servidor o en CI. Para promover o revertir versiones usa un token de Studio con `releases:activate`. Si recibes `202 approval_required`, obtén la aprobación en Ting Studio y repite la petición con el `approvalId` de un solo uso.

- Los manifiestos y archivos de Stable son públicos aunque la página del juego sea privada. El actualizador usa Stable.
- Test requiere una sesión de Studio. El propietario y los administradores pueden leer el manifiesto. Solo el propietario puede descargar archivos.
- Cada plataforma y canal conserva la versión activa y hasta dos anteriores. Al revertir se cambia la versión activa. Los jugadores la reciben en la siguiente actualización.
