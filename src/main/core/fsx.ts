import { constants, promises as fs } from 'node:fs'
import path from 'node:path'
import { numbered } from '../../shared/names'
import { native } from './native-win'

export interface FileTimes {
  birthNs: string
  mtimeNs: string
}

export async function exists(p: string): Promise<boolean> {
  try {
    await fs.lstat(p)
    return true
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw e
  }
}

export async function readTimes(p: string): Promise<FileTimes> {
  const s = await fs.stat(p, { bigint: true })
  return { birthNs: String(s.birthtimeNs), mtimeNs: String(s.mtimeNs) }
}

/** ينقل تاريخي الإنشاء والتعديل. تاريخ الإنشاء لا يُكتب إلا في Windows. */
export async function applyTimes(p: string, t: FileTimes): Promise<void> {
  if (native) {
    await retry(async () => native!.setTimes(p, BigInt(t.birthNs), BigInt(t.mtimeNs)))
    return
  }
  const seconds = Number(BigInt(t.mtimeNs) / 1000n) / 1e6
  await fs.utimes(p, seconds, seconds)
}

const TRANSIENT = new Set(['EBUSY', 'EPERM', 'EACCES'])

/** مضاد الفيروسات والمستكشف يمسكان الملفات للحظات، فنعيد المحاولة قبل أن نفشل */
export async function retry<T>(fn: () => Promise<T>, attempts = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn()
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? ''
      if (i >= attempts || !TRANSIENT.has(code)) throw e
      await new Promise((r) => setTimeout(r, 80 * i))
    }
  }
}

/** نقل لا يستبدل ملفاً موجوداً أبداً. fs.rename وحدها تستبدل بصمت. */
export async function moveExclusive(from: string, to: string): Promise<void> {
  await retry(async () => {
    if (native) return native.move(from, to)
    try {
      await fs.link(from, to)
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (code === 'EEXIST' || code === 'ENOENT' || code === 'EXDEV') throw e
      if (await exists(to)) throw Object.assign(new Error('exists'), { code: 'EEXIST' })
      await fs.rename(from, to)
      return
    }
    await fs.unlink(from)
  })
}

/** ينقل الملف إلى المجلد بالاسم المطلوب، ويضيف رقماً إن كان محجوزاً. يعيد المسار النهائي. */
export async function moveUnique(from: string, dir: string, name: string, ext: string): Promise<string> {
  for (let i = 1; i < 10_000; i++) {
    const to = path.join(dir, numbered(name, i) + ext)
    if (await exists(to)) continue
    try {
      await moveExclusive(from, to)
      return to
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
  throw new Error('تعذر إيجاد اسم متاح')
}

export async function writeAtomic(file: string, data: string): Promise<void> {
  const tmp = `${file}.tmp`
  const h = await fs.open(tmp, constants.O_CREAT | constants.O_TRUNC | constants.O_WRONLY)
  try {
    await h.writeFile(data)
    await h.sync()
  } finally {
    await h.close()
  }
  await retry(() => fs.rename(tmp, file))
}
