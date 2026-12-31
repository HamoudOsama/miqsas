import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { OpKind, Selection, Settings, Totals } from '../../shared/types'
import type { Disposal } from './disposer'
import { writeAtomic, type FileTimes } from './fsx'

export interface ReviewedRecord {
  path: string
  size: number
  mtimeMs: number
  fp: string
}

/** مراحل العملية بالترتيب. تُكتب على القرص قبل كل خطوة حتى يمكن إكمالها بعد انقطاع مفاجئ. */
export type Phase = 'writing' | 'disposing' | 'placing' | 'done' | 'undoing' | 'undone'

export interface OpRecord {
  id: string
  kind: OpKind
  at: number
  root: string
  phase: Phase
  original: { path: string; size: number; times: FileTimes }
  name: string
  selection: Selection | null
  temp?: string
  guard?: string
  disposal?: Disposal
  output?: { path: string; size: number }
  savedBytes: number
}

interface Data {
  version: 1
  settings: Settings
  totals: Totals
  lastRoot: string | null
  reviewed: ReviewedRecord[]
  ops: OpRecord[]
}

const DEFAULTS: Data = {
  version: 1,
  settings: { cutMode: 'fast', sort: 'newest', volume: 0.8, muted: false, sounds: true },
  totals: { cut: 0, kept: 0, discarded: 0, savedBytes: 0 },
  lastRoot: null,
  reviewed: [],
  ops: []
}

function cleanSettings(s: Settings): Settings {
  const d = DEFAULTS.settings
  return {
    cutMode: ['fast', 'precise'].includes(s.cutMode) ? s.cutMode : d.cutMode,
    sort: ['newest', 'oldest', 'largest'].includes(s.sort) ? s.sort : d.sort,
    volume: Number.isFinite(s.volume) ? Math.min(1, Math.max(0, s.volume)) : d.volume,
    muted: s.muted === true,
    sounds: s.sounds !== false
  }
}

const MAX_OPS = 1000
const pathKey = (p: string): string => (process.platform === 'win32' ? p.toLowerCase() : p)

/** ينسخ سجل المراجعة والتراجع من مجلد الاسم السابق عند أول تشغيل بالاسم الجديد، ولا يمس القديم */
export async function adoptState(from: string, to: string): Promise<void> {
  const exists = (f: string): Promise<boolean> => fs.access(f).then(() => true, () => false)
  if (await exists(path.join(to, 'state.json')) || await exists(path.join(to, 'state.json.bak'))) return
  await fs.mkdir(to, { recursive: true })
  // الاحتياطي أولاً: وجود state.json يعني أن النقل اكتمل
  for (const name of ['state.json.bak', 'state.json']) {
    const old = path.join(from, name)
    if (await exists(old)) await fs.copyFile(old, path.join(to, name)).catch(() => {})
  }
}

export class Store {
  private data: Data = structuredClone(DEFAULTS)
  private byPath = new Map<string, ReviewedRecord>()
  private bySize = new Map<number, ReviewedRecord[]>()
  private writing: Promise<void> = Promise.resolve()

  constructor(private readonly file: string) {}

  async load(): Promise<void> {
    for (const candidate of [this.file, `${this.file}.bak`]) {
      try {
        const raw = JSON.parse(await fs.readFile(candidate, 'utf8')) as Partial<Data>
        this.data = {
          ...structuredClone(DEFAULTS),
          ...raw,
          settings: cleanSettings({ ...DEFAULTS.settings, ...raw.settings }),
          totals: { ...DEFAULTS.totals, ...raw.totals }
        }
        break
      } catch {
        // ملف غير موجود أو تالف: نجرب النسخة الاحتياطية ثم نبدأ من جديد
      }
    }
    for (const r of this.data.reviewed) this.index(r)
  }

  get settings(): Settings {
    return this.data.settings
  }
  get totals(): Totals {
    return this.data.totals
  }
  get lastRoot(): string | null {
    return this.data.lastRoot
  }
  get ops(): readonly OpRecord[] {
    return this.data.ops
  }

  async setLastRoot(root: string): Promise<void> {
    this.data.lastRoot = root
    await this.save()
  }

  async patchSettings(patch: Partial<Settings>): Promise<Settings> {
    this.data.settings = cleanSettings({ ...this.data.settings, ...patch })
    await this.save()
    return this.data.settings
  }

  addTotals(delta: Partial<Totals>): void {
    const t = this.data.totals
    t.cut = Math.max(0, t.cut + (delta.cut ?? 0))
    t.kept = Math.max(0, t.kept + (delta.kept ?? 0))
    t.discarded = Math.max(0, t.discarded + (delta.discarded ?? 0))
    t.savedBytes = Math.max(0, t.savedBytes + (delta.savedBytes ?? 0))
  }

  async putOp(op: OpRecord): Promise<void> {
    if (!this.data.ops.includes(op)) this.data.ops.push(op)
    if (this.data.ops.length > MAX_OPS) this.data.ops.splice(0, this.data.ops.length - MAX_OPS)
    await this.save()
  }

  async dropOp(op: OpRecord): Promise<void> {
    this.data.ops = this.data.ops.filter((o) => o !== op)
    await this.save()
  }

  doneOp(id: string): OpRecord | null {
    return this.data.ops.find((o) => o.id === id && o.phase === 'done') ?? null
  }

  lastUndoable(): OpRecord | null {
    return this.data.ops.findLast((o) => o.phase === 'done') ?? null
  }

  async markReviewed(file: string): Promise<void> {
    const s = await fs.stat(file)
    const record = { path: file, size: s.size, mtimeMs: s.mtimeMs, fp: await fingerprint(file, s.size) }
    this.unmark(file)
    this.data.reviewed.push(record)
    this.index(record)
    await this.save()
  }

  unmark(file: string): void {
    const old = this.byPath.get(pathKey(file))
    if (!old) return
    this.byPath.delete(pathKey(file))
    this.bySize.set(old.size, (this.bySize.get(old.size) ?? []).filter((r) => r !== old))
    this.data.reviewed = this.data.reviewed.filter((r) => r !== old)
  }

  /** يتعرف على المقطع حتى لو نُقل مجلده أو أعيدت تسميته خارج التطبيق */
  async isReviewed(file: string, size: number, mtimeMs: number): Promise<boolean> {
    const known = this.byPath.get(pathKey(file))
    if (known && known.size === size && Math.abs(known.mtimeMs - mtimeMs) < 2000) return true
    const sameSize = this.bySize.get(size)
    if (!sameSize?.length) return false
    const fp = await fingerprint(file, size).catch(() => '')
    return sameSize.some((r) => r.fp === fp)
  }

  private index(r: ReviewedRecord): void {
    this.byPath.set(pathKey(r.path), r)
    const list = this.bySize.get(r.size)
    if (list) list.push(r)
    else this.bySize.set(r.size, [r])
  }

  save(): Promise<void> {
    const next = this.writing.then(async () => {
      await fs.mkdir(path.dirname(this.file), { recursive: true })
      await fs.copyFile(this.file, `${this.file}.bak`).catch(() => {})
      await writeAtomic(this.file, JSON.stringify(this.data))
    })
    this.writing = next.catch(() => {})
    return next
  }
}

/** بصمة سريعة: الحجم وأول 64 ك.ب وآخرها */
export async function fingerprint(file: string, size: number): Promise<string> {
  const CHUNK = 64 * 1024
  const h = await fs.open(file, 'r')
  try {
    const hash = createHash('sha1').update(String(size))
    const buf = Buffer.alloc(CHUNK)
    for (const pos of size > CHUNK ? [0, size - CHUNK] : [0]) {
      const { bytesRead } = await h.read(buf, 0, CHUNK, pos)
      hash.update(buf.subarray(0, bytesRead))
    }
    return hash.digest('hex')
  } finally {
    await h.close()
  }
}
