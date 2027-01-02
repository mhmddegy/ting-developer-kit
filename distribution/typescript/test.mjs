import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { TingUpdater, UpdaterError } from './index.js'

// Node accepts the action name as its script path, so the tests exercise real pipes.
const cwd = process.cwd()
const dir = mkdtempSync(join(tmpdir(), 'ting-js-'))
const game = join(dir, 'game & files')
function create(mode = 'ok') {
  return new TingUpdater(process.execPath, join(dir, mode), game, 'fr')
}
const script = String.raw`
const assert = require('node:assert/strict')
const { basename } = require('node:path')
const action = basename(process.argv[1])
const mode = basename(process.argv[3])
assert.deepEqual(process.argv.slice(2), ['--config', process.argv[3], '--dir', process.cwd() + require('node:path').sep + 'game & files', '--locale', 'fr'])
const emit = (type, extra) => console.log(JSON.stringify({ type, action, ...extra }))
if (mode === 'control' || mode === 'cancel') {
  setTimeout(() => process.exit(2), 3000).unref()
  const lines = require('node:readline').createInterface({ input: process.stdin })
  const expected = mode === 'control' ? ['pause', 'resume'] : ['cancel']
  lines.on('line', cmd => {
    assert.equal(cmd, expected.shift())
    if (expected.length === 0) {
      if (mode === 'cancel') {
        process.exitCode = 1
        emit('error', { code: 'cancelled', message: 'Annulé' })
      } else emit('result', { releaseId: 'ok' })
      lines.close()
      process.stdout.write('', () => process.exit(process.exitCode ?? 0))
    }
  })
  emit('progress', { bytesDone: 7 })
} else if (mode !== 'empty') {
  emit('result', { action: mode === 'wrong' ? 'bad' : action })
  if (mode === 'fail') process.exitCode = 1
  if (mode === 'duplicate') emit('result')
}
`
test.before(() => {
  process.chdir(dir)
  for (const action of ['check', 'update', 'repair', 'launch', 'news']) writeFileSync(action, script)
})
test.after(() => {
  process.chdir(cwd)
  rmSync(dir, { recursive: true })
})

test('absolute paths and spawn errors', async () => {
  assert.throws(() => new TingUpdater('relative', dir, game), TypeError)
  await assert.rejects(new TingUpdater(join(dir, 'missing.exe'), dir, game).check(), { code: 'ENOENT' })
})

test('actions and controls', async () => {
  const updater = create('control')
  assert.equal(updater.pause(), false)
  const result = await updater.installOrUpdate({
    onProgress: async e => {
      assert.equal(e.bytesDone, 7)
      await assert.rejects(updater.news(), /in progress/)
      assert.ok(updater.pause() && updater.resume())
    }
  })
  assert.equal(result.releaseId, 'ok')
  assert.equal(updater.cancel(), false)
  for (const action of ['check', 'repair', 'launch', 'news']) assert.equal((await create()[action]()).action, action)
})

test('cooperative cancellation and listener cleanup', async () => {
  const updater = create('cancel')
  await assert.rejects(updater.repair({ onProgress() { updater.cancel() } }),
    error => error instanceof UpdaterError && error.code === 'cancelled' && error.message === 'Annulé')
  const controller = new AbortController()
  await assert.rejects(updater.repair({ signal: controller.signal, onProgress() { controller.abort() } }), { name: 'AbortError' })
  await assert.rejects(updater.repair({ onProgress() { throw new Error('callback') } }), /callback/)
  assert.equal(updater.pause(), false)
})

test('reject missing, wrong, duplicate and nonzero results', async () => {
  for (const mode of ['empty', 'wrong', 'duplicate', 'fail']) await assert.rejects(create(mode).check())
})
