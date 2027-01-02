import { spawn } from 'node:child_process'
import { isAbsolute } from 'node:path'
import { createInterface } from 'node:readline'

export class UpdaterError extends Error {
  constructor(code, message) {
    super(message || 'Update failed')
    this.name = 'UpdaterError'
    this.code = code || 'unknown'
  }
}

function fullyQualified(path) {
  return typeof path === 'string' && !path.includes('\0') && isAbsolute(path)
    && (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(path))
}

export class TingUpdater {
  #engine
  #args
  #active

  constructor(engine, config, installDirectory, locale = 'en') {
    if (![engine, config, installDirectory].every(fullyQualified)) {
      throw new TypeError('Absolute paths are required.')
    }
    if (process.platform === 'win32' && !/\.exe$/i.test(engine)) {
      throw new TypeError('Use a trusted updater .exe.')
    }
    if (typeof locale !== 'string') throw new TypeError('Invalid locale.')
    this.#engine = engine
    this.#args = ['--config', config, '--dir', installDirectory, '--locale', locale]
  }

  check(options) { return this.#run('check', options) }
  installOrUpdate(options) { return this.#run('update', options) }
  repair(options) { return this.#run('repair', options) }
  launch(options) { return this.#run('launch', options) }
  news(options) { return this.#run('news', options) }
  pause() { return this.#send('pause') }
  resume() { return this.#send('resume') }
  cancel() { return this.#send('cancel') }

  #send(command) {
    if (!this.#active?.stdin.writable) return false
    this.#active.stdin.write(command + '\n')
    return true
  }

  async #run(action, { onProgress, signal } = {}) {
    signal?.throwIfAborted()
    if (this.#active) throw new Error('An updater operation is in progress.')
    const child = spawn(this.#engine, [action, ...this.#args], {
      shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
    })
    this.#active = child
    // The process may exit between a button press and the pipe write.
    child.stdin.on('error', () => {})
    let startError
    child.on('error', error => { startError = error })
    const closed = new Promise(resolve => child.once('close', resolve))
    const cancel = () => this.cancel()
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })
    try {
      signal?.addEventListener('abort', cancel, { once: true })
      let terminal
      for await (const line of lines) {
        const event = JSON.parse(line)
        if (terminal || event?.action !== action || !['progress', 'result', 'error'].includes(event.type)) {
          throw new Error('Unexpected updater message.')
        }
        if (event.type === 'progress') await onProgress?.(event)
        else terminal = event
      }
      const code = await closed
      if (startError) throw startError
      if (terminal?.type === 'error') {
        signal?.throwIfAborted()
        throw new UpdaterError(terminal.code, terminal.message)
      }
      if (code !== 0 || !terminal) throw new Error('Updater exited without a successful result.')
      return terminal
    } finally {
      signal?.removeEventListener('abort', cancel)
      lines.close()
      if (child.pid && child.exitCode === null && child.signalCode === null) child.kill()
      await closed
      this.#active = undefined
    }
  }
}
