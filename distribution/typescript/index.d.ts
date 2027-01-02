export type Action = 'check' | 'update' | 'repair' | 'launch' | 'news'

export interface UpdaterEvent {
  type: 'progress' | 'result'
  action: Action
  projectId?: string
  releaseId?: string
  updateAvailable: boolean
  bytesDone: number
  bytesTotal: number
  bytesPerSecond: number
  etaSeconds: number
  path?: string
  downloadedFiles: number
  reusedFiles: number
  pid?: number
  news?: { news: string; notice: string }
}

export interface UpdaterOptions {
  signal?: AbortSignal
  onProgress?: (event: UpdaterEvent) => void | Promise<void>
}

export class UpdaterError extends Error {
  constructor(code: string, message: string)
  readonly code: string
}

export class TingUpdater {
  constructor(engine: string, config: string, installDirectory: string, locale?: string)
  check(options?: UpdaterOptions): Promise<UpdaterEvent>
  installOrUpdate(options?: UpdaterOptions): Promise<UpdaterEvent>
  repair(options?: UpdaterOptions): Promise<UpdaterEvent>
  launch(options?: UpdaterOptions): Promise<UpdaterEvent>
  news(options?: UpdaterOptions): Promise<UpdaterEvent>
  pause(): boolean
  resume(): boolean
  cancel(): boolean
}
