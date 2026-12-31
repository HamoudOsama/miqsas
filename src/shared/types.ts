export type CutMode = 'fast' | 'precise'
export type SortOrder = 'newest' | 'oldest' | 'largest'

export interface Clip {
  id: string
  /** اسم الملف دون الامتداد */
  title: string
  ext: string
  /** مجلد اللعبة كما هو نسبةً إلى المجلد المختار، أو فارغ إن كان في الجذر */
  folder: string
  size: number
  mtimeMs: number
}

export interface AudioTrack {
  index: number
  codec: string
  channels: number
  title: string
}

export interface MediaInfo {
  duration: number
  startTime: number
  width: number
  height: number
  fps: number
  videoCodec: string
  tenBit: boolean
  bitrate: number
  audio: AudioTrack[]
  /** Chromium لا يشغّل هذا الترميز مباشرة، فنحتاج نسخة معاينة */
  needsProxy: boolean
}

export interface Selection {
  start: number
  end: number
}

export interface Settings {
  cutMode: CutMode
  sort: SortOrder
  volume: number
  muted: boolean
  sounds: boolean
}

export interface Totals {
  cut: number
  kept: number
  discarded: number
  savedBytes: number
}

export type OpKind = 'cut' | 'rename' | 'keep' | 'discard'

export interface OpenedFolder {
  root: string
  rootName: string
  clips: Clip[]
  reviewed: number
}

export interface AppState {
  settings: Settings
  totals: Totals
  lastRoot: string | null
  undoLabel: string | null
  platform: string
  version: string
  /** عمليات أُكملت أو أُلغيت بأمان بعد إغلاق مفاجئ */
  recovered: number
}

export interface CommitRequest {
  clipId: string
  name: string
  selection: Selection
  mode: CutMode
}

export type JobStatus = 'queued' | 'running' | 'done' | 'failed'

export interface JobUpdate {
  id: string
  kind: OpKind | 'undo'
  clipId: string
  title: string
  status: JobStatus
  progress: number
  error?: string
  /** أين ذهب الأصل */
  disposal?: 'bin' | 'folder'
  finalName?: string
  totals?: Totals
  undoLabel?: string | null
}

/** قرار سابق في المجلد المفتوح، يظهر في قائمتي المحفوظ والمستبعد */
export interface HistoryItem {
  id: string
  kind: OpKind
  title: string
  size: number
  at: number
  /** ما زال الملف حيث تركناه: في مجلده، أو في السلة إن استُبعد */
  available: boolean
}

export interface UndoResult {
  /** وقت القرار الأصلي */
  at: number
  clip: Clip
  kind: OpKind
  name: string
  selection: Selection | null
  root: string
  totals: Totals
  undoLabel: string | null
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export interface Api {
  state(): Promise<AppState>
  chooseFolder(): Promise<string | null>
  pathForFile(file: File): string
  openFolder(path: string): Promise<Result<OpenedFolder>>
  probe(clipId: string): Promise<Result<MediaInfo>>
  waveform(clipId: string): Promise<number[]>
  requestThumbs(clipId: string, count: number): void
  keyframe(clipId: string, time: number): Promise<number>
  proxy(clipId: string): Promise<Result<string>>
  prefetch(clipId: string): void
  commit(request: CommitRequest): Promise<string>
  keep(clipId: string): Promise<string>
  discard(clipId: string): Promise<string>
  /** دون معرّف: آخر قرار */
  undo(opId?: string): Promise<Result<UndoResult>>
  history(): Promise<HistoryItem[]>
  showOutput(opId: string): void
  saveSettings(patch: Partial<Settings>): Promise<Settings>
  openBin(): void
  reveal(): void
  onJob(cb: (job: JobUpdate) => void): () => void
  onThumb(cb: (t: { clipId: string; index: number; url: string }) => void): () => void
  onProxyProgress(cb: (p: { clipId: string; progress: number }) => void): () => void
}
