import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { TEMP_PREFIX, TRASH_FOLDER } from '../../shared/names'
import { exists, moveUnique, retry } from './fsx'
import { UserError } from './errors'

export interface Disposal {
  method: 'bin' | 'folder'
  /** المسار الفعلي للملف بعد نقله، ومنه يعيده التراجع */
  path: string
}

export type Recycle = (file: string) => Promise<void>

export const guardPath = (dir: string): string =>
  path.join(dir, `${TEMP_PREFIX}guard-${randomBytes(5).toString('hex')}`)

/**
 * ينقل الملفات إلى سلة المحذوفات دون احتمال فقدانها.
 *
 * Windows يمحو الملف نهائياً وبصمت إن كان أكبر من سعة السلة أو كانت السلة معطلة. لذلك ننشئ
 * رابطاً صلباً للملف قبل نقله: إن وصل إلى السلة أزلنا الرابط، وإن مُحي بقيت البيانات كاملة
 * في الرابط فننقله إلى «_للحذف». وحيث لا تتوفر الروابط الصلبة لا نجازف بالسلة أصلاً.
 */
export class Disposer {
  constructor(
    private readonly recycle: Recycle,
    private readonly binRoots: (file: string) => Promise<string[]> = defaultBinRoots
  ) {}

  async dispose(file: string, root: string, guard = guardPath(path.dirname(file))): Promise<Disposal> {
    try {
      await retry(() => fs.link(file, guard), 3)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw e
      return this.toFolder(file, root)
    }

    // لا نميّز قرصاً بلا سلة من ملف مقفل للحظة، فنعيد المحاولة ثم نتحقق من الواقع نفسه
    for (const wait of [0, 150, 400]) {
      if (wait) await new Promise((r) => setTimeout(r, wait))
      await this.recycle(file).catch(() => {})
      if (!(await exists(file))) break
    }

    if (await exists(file)) {
      await retry(() => fs.unlink(guard))
      return this.toFolder(file, root)
    }
    const binned = await this.findInBin(file, guard)
    if (binned) {
      await retry(() => fs.unlink(guard))
      return { method: 'bin', path: binned }
    }
    return this.toFolder(guard, root, file)
  }

  /** ينقل الملف إلى «_للحذف» في المجلد المختار مع الحفاظ على مجلد اللعبة */
  async toFolder(file: string, root: string, original = file): Promise<Disposal> {
    const { name, ext, dir } = path.parse(original)
    const rel = path.relative(root, dir)
    const inside = rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
    const targets = [path.join(dir, TRASH_FOLDER)]
    if (inside) targets.unshift(path.join(root, TRASH_FOLDER, rel))
    let last: unknown
    for (const dirPath of targets) {
      try {
        await fs.mkdir(dirPath, { recursive: true })
        return { method: 'folder', path: await moveUnique(file, dirPath, name, ext) }
      } catch (e) {
        last = e
      }
    }
    throw last
  }

  /** يعيد الملف إلى مساره. إن شُغل المسار بملف آخر يأخذ رقماً. */
  async restore(d: Disposal, to: string): Promise<string> {
    if (!(await exists(d.path))) {
      throw new UserError(
        d.method === 'bin'
          ? 'لم يعد الأصل في سلة المحذوفات، ولا يمكن التراجع بعد إفراغها.'
          : `لم يعد الأصل في مجلد «${TRASH_FOLDER}»، فلا يمكن التراجع.`
      )
    }
    await fs.mkdir(path.dirname(to), { recursive: true })
    const { dir, name, ext } = path.parse(to)
    const final = await moveUnique(d.path, dir, name, ext)
    if (d.method === 'bin') await this.dropBinRecord(d.path)
    return final
  }

  /** بعد إعادة الملف يبقى في السلة سجلّه فقط (لا الملف نفسه) فنزيله كي لا يظهر مدخل وهمي */
  private async dropBinRecord(binned: string): Promise<void> {
    const { dir, base } = path.parse(binned)
    const record =
      process.platform === 'win32'
        ? base.startsWith('$R') && path.join(dir, `$I${base.slice(2)}`)
        : path.join(dir, '..', 'info', `${base}.trashinfo`)
    if (record) await fs.unlink(record).catch(() => {})
  }

  private async findInBin(file: string, guard: string): Promise<string | null> {
    const want = await fs.stat(guard, { bigint: true })
    if (want.nlink < 2n) return null
    const ext = path.extname(file).toLowerCase()
    for (const dir of await this.binRoots(file)) {
      const names = await fs.readdir(dir).catch(() => [] as string[])
      for (const n of names) {
        if (n.startsWith('$I') || path.extname(n).toLowerCase() !== ext) continue
        const p = path.join(dir, n)
        const s = await fs.stat(p, { bigint: true }).catch(() => null)
        if (s && s.ino === want.ino && s.dev === want.dev) return p
      }
    }
    return null
  }
}

async function defaultBinRoots(file: string): Promise<string[]> {
  if (process.platform === 'win32') {
    const bin = path.join(path.parse(path.resolve(file)).root, '$Recycle.Bin')
    const users = await fs.readdir(bin).catch(() => [] as string[])
    return users.map((sid) => path.join(bin, sid))
  }
  const data = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local/share')
  return [path.join(data, 'Trash/files')]
}

