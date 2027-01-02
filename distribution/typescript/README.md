# @ting-gg/updater

Use `npm install @ting-gg/updater@1.0.0` with a Node.js 18+ desktop app or Electron main process. The package includes TypeScript definitions and has no runtime dependencies. Bundle the verified [Ting updater 1.0.0 executable](https://github.com/mhmddegy/ting-developer-kit/releases/tag/distribution-v1.0.0) for Windows or Linux separately. Use trusted absolute paths to the binary and the player-facing Ting.Config.json, both outside the dedicated writable game directory. Never ship a publisher token. In Electron, expose only specific actions to a renderer and keep paths under main-process control.

```ts
import { TingUpdater, UpdaterError } from '@ting-gg/updater'

const updater = new TingUpdater(enginePath, configPath, gameDir, 'en')
try {
  const status = await updater.check()
  if (status.updateAvailable) {
    await updater.installOrUpdate({
      onProgress: e => console.log(e.bytesDone, e.bytesTotal)
    })
  }
  await updater.launch()
} catch (error) {
  if (error instanceof UpdaterError) console.error(error.code, error.message)
  else throw error
}
```

Run one operation at a time. `pause()`, `resume()` and `cancel()` send transfer controls and return false when unavailable. Pass `{ signal: controller.signal }` for cooperative cancellation with AbortController. Use `repair()` to restore the current stable files and `news()` to fetch news and notices. Render these as untrusted text. Updates follow the stable release including publisher rollbacks. These APIs do not publish releases.

From this folder run `node example.mjs <updater> <config> <game-dir> [check|update|repair|launch|news] [locale]`. Test with `npm test` and package with `npm pack`.
