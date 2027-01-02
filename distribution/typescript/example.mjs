import { TingUpdater } from '@ting-gg/updater'

const [engine, config, directory, action = 'check', locale = 'en'] = process.argv.slice(2)
const updater = new TingUpdater(engine, config, directory, locale)
const operations = new Map([
  ['check', () => updater.check()],
  ['update', () => updater.installOrUpdate({ onProgress })],
  ['repair', () => updater.repair({ onProgress })],
  ['launch', () => updater.launch()],
  ['news', () => updater.news()]
])
function onProgress(e) { console.error(e.bytesDone, '/', e.bytesTotal, 'bytes') }

process.once('SIGINT', () => updater.cancel())
try {
  if (!operations.has(action)) throw new Error('Unknown operation.')
  console.log(JSON.stringify(await operations.get(action)()))
} catch (error) {
  console.error(error.code, error.message)
  process.exitCode = 1
}
