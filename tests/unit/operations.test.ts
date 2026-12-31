import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Disposer, type Recycle } from '../../src/main/core/disposer'
import { setFfmpegDir } from '../../src/main/core/ffmpeg'
import { exists } from '../../src/main/core/fsx'
import { probe, keyframeBefore } from '../../src/main/core/media'
import { Operations } from '../../src/main/core/operations'
import { scan } from '../../src/main/core/scanner'
import { adoptState, Store } from '../../src/main/core/store'
import { TEMP_PREFIX, TRASH_FOLDER } from '../../src/shared/names'
import type { CutMode } from '../../src/shared/types'

const FF = process.env.MIQSAS_FFMPEG_DIR ?? ''
setFfmpegDir([FF])
const exe = (t: string) => (FF ? path.join(FF, t) : t)

let samples: string
let work: string
let bin: string
let store: Store
const OLD = new Date('2024-03-05T10:20:30.500Z')

beforeAll(async () => {
  samples = await fs.mkdtemp(path.join(os.tmpdir(), 'qs-samples-'))
  // إطار مفتاحي كل 4 ثوان مع إطارات B وثلاثة مسارات صوت، كما يسجل OBS
  const make = (out: string, extra: string[] = []) =>
    execFileSync(exe('ffmpeg'), [
      '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30:d=30',
      '-f', 'lavfi', '-i', 'sine=440:d=30', '-f', 'lavfi', '-i', 'sine=880:d=30', '-f', 'lavfi', '-i', 'sine=220:d=30',
      '-map', '0', '-map', '1', '-map', '2', '-map', '3',
      '-c:v', 'libx264', '-preset', 'veryfast', '-bf', '3', '-g', '120', '-sc_threshold', '0', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-metadata:s:a:0', 'title=Game', '-metadata:s:a:1', 'title=Mic', '-metadata:s:a:2', 'title=Discord',
      ...extra, path.join(samples, out)
    ])
  make('a.mp4')
  make('a.mkv')
})

beforeEach(async () => {
  work = await fs.mkdtemp(path.join(os.tmpdir(), 'qs-قص-'))
  bin = path.join(work, '..', `${path.basename(work)}-bin`)
  await fs.mkdir(bin)
  store = new Store(path.join(work, '..', `${path.basename(work)}-state`, 'state.json'))
  await store.load()
})
afterEach(async () => {
  for (const s of ['', '-bin', '-state', '-renamed', '-fresh']) await fs.rm(work + s, { recursive: true, force: true })
})

let n = 0
const toBin: Recycle = (f) => fs.rename(f, path.join(bin, `$R${++n}${path.extname(f)}`))
/** ما يفعله Windows مع ملف أكبر من سعة السلة: ينجح ظاهرياً ويمحو الملف */
const nuke: Recycle = (f) => fs.unlink(f)
const refuse: Recycle = () => Promise.reject(new Error('no recycle bin'))
const ops = (r: Recycle = toBin) => new Operations(store, new Disposer(r, async () => [bin]))

async function place(sample = 'a.mp4', name = '2024.03.05 - 10.20.30.02.DVR', folder = 'Valorant') {
  const dir = path.join(work, folder)
  await fs.mkdir(dir, { recursive: true })
  const file = path.join(dir, name + path.extname(sample))
  await fs.copyFile(path.join(samples, sample), file)
  await fs.utimes(file, OLD, OLD)
  const size = (await fs.stat(file)).size
  return { file, dir, size, bytes: await fs.readFile(file) }
}
async function commit(o: Operations, file: string, name: string, start: number, end: number, mode: CutMode = 'fast') {
  return o.commit({ file, root: work, size: (await fs.stat(file)).size, name, selection: { start, end }, mode, info: await probe(file) })
}
const leftovers = async (dir: string) => (await fs.readdir(dir)).filter((f) => f.startsWith(TEMP_PREFIX))

describe('القص', () => {
  for (const sample of ['a.mp4', 'a.mkv'])
    it(`${sample}: يبدأ من الإطار المفتاحي السابق ويحفظ كل مسارات الصوت والتاريخ`, async () => {
      const { file, dir } = await place(sample)
      const op = await commit(ops(), file, 'هدف: خرافي', 13.5, 20)
      const out = path.join(dir, 'هدف خرافي' + path.extname(sample))
      expect(op.output!.path).toBe(out)
      expect(await fs.readdir(dir)).toEqual([path.basename(out)])
      const info = await probe(out)
      expect(info.duration).toBeGreaterThan(7.8)
      expect(info.duration).toBeLessThan(8.3)
      expect(info.audio).toHaveLength(3)
      if (sample.endsWith('mkv')) expect(info.audio.map((a) => a.title)).toEqual(['Game', 'Mic', 'Discord'])
      expect((await fs.stat(out)).mtimeMs).toBe(OLD.getTime())
      expect(await fs.readdir(bin)).toHaveLength(1)
    })

  it('الإطار المفتاحي', async () => {
    for (const s of ['a.mp4', 'a.mkv']) {
      const f = path.join(samples, s)
      const info = await probe(f)
      for (const [t, k] of [[0, 0], [3.9, 0], [4.05, 4], [13.5, 12], [29.9, 28]]) {
        expect(Math.abs((await keyframeBefore(f, t, info)) - k), `${s} @${t}`).toBeLessThan(0.05)
      }
    }
  })

  it('الوضع الدقيق يلتزم بالبداية المحددة', async () => {
    const { file } = await place()
    const op = await commit(ops(), file, 'دقيق', 13.5, 20, 'precise')
    const info = await probe(op.output!.path)
    expect(info.duration).toBeGreaterThan(6.3)
    expect(info.duration).toBeLessThan(6.7)
    expect(info.audio).toHaveLength(3)
  })

  it('يرقم الأسماء المكررة ولا يستبدل ملفاً', async () => {
    const a = await place('a.mp4', 'one')
    const b = await place('a.mp4', 'two')
    await commit(ops(), a.file, 'هدف', 4, 10)
    await commit(ops(), b.file, 'هدف', 4, 10)
    expect((await fs.readdir(a.dir)).sort()).toEqual(['هدف (2).mp4', 'هدف.mp4'])
  })

  it('يقبل اسم الأصل نفسه', async () => {
    const { file, dir } = await place('a.mp4', 'same')
    await commit(ops(), file, 'same', 4, 10)
    expect(await fs.readdir(dir)).toEqual(['same.mp4'])
  })

  it('دون تحديد: إعادة تسمية فقط والمحتوى كما هو', async () => {
    const { file, dir, bytes } = await place()
    const op = await commit(ops(), file, 'كامل', 0, (await probe(file)).duration)
    expect(op.kind).toBe('rename')
    expect((await fs.readFile(path.join(dir, 'كامل.mp4'))).equals(bytes)).toBe(true)
    expect(await fs.readdir(bin)).toEqual([])
  })

  it('ملف تالف: يفشل والأصل في مكانه دون مخلفات', async () => {
    const { file, dir } = await place()
    const info = await probe(file)
    await fs.writeFile(file, Buffer.alloc(5000, 7))
    const size = 5000
    await expect(
      ops().commit({ file, root: work, size, name: 'x', selection: { start: 4, end: 10 }, mode: 'fast', info })
    ).rejects.toThrow()
    expect(await fs.readdir(dir)).toEqual([path.basename(file)])
    expect(store.ops).toHaveLength(0)
  })
})

describe('لا يُمحى ملف أبداً', () => {
  it('ملف أكبر من سعة السلة ينتهي في «_للحذف» كاملاً', async () => {
    const { file, bytes, size } = await place()
    const op = await ops(nuke).discard(file, work, size)
    expect(op.disposal).toEqual({ method: 'folder', path: path.join(work, TRASH_FOLDER, 'Valorant', path.basename(file)) })
    expect((await fs.readFile(op.disposal!.path)).equals(bytes)).toBe(true)
    expect(await exists(file)).toBe(false)
  })

  it('قرص بلا سلة: إلى «_للحذف»، والقص يكتمل', async () => {
    const { file, dir, bytes } = await place()
    const op = await commit(ops(refuse), file, 'هدف', 8, 14)
    expect(op.disposal!.method).toBe('folder')
    expect((await fs.readFile(op.disposal!.path)).equals(bytes)).toBe(true)
    expect(await fs.readdir(dir)).toEqual(['هدف.mp4'])
  })

  it('ملف مقفل للحظة: يعيد المحاولة وينتهي في السلة', async () => {
    const { file, size } = await place()
    let tries = 0
    const busy: Recycle = async (f) => {
      if (++tries < 3) throw new Error('sharing violation')
      await toBin(f)
    }
    expect((await ops(busy).discard(file, work, size)).disposal!.method).toBe('bin')
  })

  it('اسمان متطابقان في «_للحذف» لا يستبدل أحدهما الآخر', async () => {
    for (let i = 0; i < 2; i++) {
      const { file, size } = await place()
      await ops(refuse).discard(file, work, size)
    }
    expect(await fs.readdir(path.join(work, TRASH_FOLDER, 'Valorant'))).toHaveLength(2)
  })

  it('لا يعمل على ملف تغيّر بعد عرضه', async () => {
    const { file, size } = await place()
    await fs.appendFile(file, 'x')
    await expect(ops().discard(file, work, size)).rejects.toThrow('تغيّر')
    expect(await exists(file)).toBe(true)
  })
})

describe('التراجع', () => {
  for (const [label, r] of [['السلة', toBin], ['«_للحذف»', nuke]] as const)
    it(`القص من ${label}: يعود الأصل بايتاً بايتاً وبتاريخه`, async () => {
      const { file, dir, bytes } = await place()
      await commit(ops(r), file, 'هدف', 8, 14)
      const { file: back } = await ops(r).undo()
      expect(back).toBe(file)
      expect((await fs.readFile(file)).equals(bytes)).toBe(true)
      expect((await fs.stat(file)).mtimeMs).toBe(OLD.getTime())
      expect(await fs.readdir(dir)).toEqual([path.basename(file)])
      expect(store.totals).toEqual({ cut: 0, kept: 0, discarded: 0, savedBytes: 0 })
      expect((await scan(work, store)).clips.map((c) => c.path)).toEqual([file])
    })

  it('الاستبعاد ثم إعادة التسمية، بالترتيب العكسي', async () => {
    const a = await place('a.mp4', 'one')
    const b = await place('a.mkv', 'two')
    await ops().discard(a.file, work, a.size)
    await commit(ops(), b.file, 'كامل', 0, 1e9)
    await ops().undo()
    expect(await exists(b.file)).toBe(true)
    await ops().undo()
    expect((await fs.readdir(a.dir)).sort()).toEqual(['one.mp4', 'two.mkv'])
    await expect(ops().undo()).rejects.toThrow('لا يوجد')
  })

  it('استرجاع مقطع بعينه من المستبعدة لا يمس ما بعده', async () => {
    const a = await place('a.mp4', 'one')
    const b = await place('a.mkv', 'two')
    const first = await ops().discard(a.file, work, a.size)
    await ops().discard(b.file, work, b.size)
    await commit(ops(), (await place('a.mp4', 'three')).file, 'كامل', 0, 1e9)
    const list = await ops().history(work)
    expect(list.map((x) => [x.kind, x.title, x.available])).toEqual([['rename', 'كامل', true], ['discard', 'two', true], ['discard', 'one', true]])
    expect(await ops().history(path.join(work, 'غيره'))).toEqual([])

    expect((await ops().undo(first.id)).file).toBe(a.file)
    expect((await fs.readFile(a.file)).equals(a.bytes)).toBe(true)
    expect(await exists(b.file)).toBe(false)
    expect(store.totals).toMatchObject({ discarded: 1, kept: 1, savedBytes: b.size })
    await expect(ops().undo(first.id)).rejects.toThrow('لا يوجد')

    for (const f of await fs.readdir(bin)) await fs.unlink(path.join(bin, f))
    expect((await ops().history(work)).map((x) => [x.title, x.available])).toEqual([['كامل', true], ['two', false]])
  })

  it('سلة أُفرغت: رسالة واضحة والمقطع الناتج لا يُمس', async () => {
    const { file, dir } = await place()
    await commit(ops(), file, 'هدف', 8, 14)
    for (const f of await fs.readdir(bin)) await fs.unlink(path.join(bin, f))
    await expect(ops().undo()).rejects.toThrow('سلة المحذوفات')
    expect(await fs.readdir(dir)).toEqual(['هدف.mp4'])
  })
})

describe('الذاكرة', () => {
  it('لا يعيد عرض ما روجع بعد إعادة التشغيل، حتى لو نُقل المجلد', async () => {
    const a = await place('a.mp4', 'one')
    const b = await place('a.mp4', 'two')
    await place('a.mkv', 'three')
    await commit(ops(), a.file, 'هدف', 8, 14)
    await ops().keep(b.file, work)
    const reopened = new Store(path.join(`${work}-state`, 'state.json'))
    await reopened.load()
    await fs.rename(path.join(work, 'Valorant'), path.join(work, 'فالورانت'))
    const { clips, reviewed } = await scan(work, reopened)
    expect(clips.map((c) => c.title)).toEqual(['three'])
    expect(clips[0].folder).toBe('فالورانت')
    expect(reviewed).toBe(2)
  })

  it('يتجاهل «_للحذف» والملفات المؤقتة', async () => {
    const { file, dir, size } = await place()
    await ops(refuse).discard(file, work, size)
    await fs.writeFile(path.join(dir, `${TEMP_PREFIX}x.mp4`), 'x')
    await fs.writeFile(path.join(dir, '~qasqasha-x.mp4'), 'x')
    expect((await scan(work, store)).clips).toEqual([])
  })

  it('ملف حالة تالف: يعود إلى النسخة الاحتياطية', async () => {
    const f = path.join(`${work}-state`, 'state.json')
    await store.patchSettings({ volume: 0.3 })
    await store.patchSettings({ volume: 0.3 })
    await fs.writeFile(f, '{oops')
    const s = new Store(f)
    await s.load()
    expect(s.settings.volume).toBe(0.3)
  })

  it('إعدادات غير صالحة لا تُحفظ', async () => {
    const s = await store.patchSettings({ volume: 9, cutMode: 'x', extra: 1 } as never)
    expect(s).toEqual({ cutMode: 'fast', sort: 'newest', volume: 1, muted: false, sounds: true })
  })

  it('تغيير اسم التطبيق: ينتقل السجل والتراجع مرة واحدة', async () => {
    const a = await place('a.mp4', 'one')
    await place('a.mkv', 'two')
    await ops().keep(a.file, work)
    const from = `${work}-state`
    const to = `${work}-renamed`
    await adoptState(from, to)
    const moved = new Store(path.join(to, 'state.json'))
    await moved.load()
    expect((await scan(work, moved)).clips.map((c) => c.title)).toEqual(['two'])
    expect(await exists(path.join(from, 'state.json'))).toBe(true)
    // ما تغيّر بعد النقل لا يطغى عليه القديم
    await moved.patchSettings({ volume: 0.1 })
    await adoptState(from, to)
    const again = new Store(path.join(to, 'state.json'))
    await again.load()
    expect(again.settings.volume).toBe(0.1)
    // تثبيت جديد بلا سجل سابق
    await adoptState(`${work}-nothing`, `${work}-fresh`)
    expect(await exists(path.join(`${work}-fresh`, 'state.json'))).toBe(false)
  })
})

describe('الاسترداد بعد انقطاع مفاجئ', () => {
  const crashAt = async (phase: 'recycle' | 'afterRecycle') => {
    const p = await place()
    const boom: Recycle = async (f) => {
      if (phase === 'afterRecycle') await toBin(f)
      // كأن الجهاز انطفأ: نحفظ ما على القرص كما هو ونوقف التنفيذ
      return new Promise(() => {})
    }
    void commit(ops(boom), p.file, 'هدف', 8, 14)
    await expect.poll(async () => (await fs.readdir(p.dir)).filter((x) => x.includes('guard')).length, { timeout: 20_000 }).toBe(1)
    if (phase === 'afterRecycle') await expect.poll(() => exists(p.file)).toBe(false)
    const s = new Store(path.join(`${work}-state`, 'state.json'))
    await s.load()
    return { ...p, s, o: new Operations(s, new Disposer(toBin, async () => [bin])) }
  }

  it('قبل نقل الأصل: يُلغى ويبقى الأصل', async () => {
    const { o, dir, file, bytes } = await crashAt('recycle')
    expect(await o.recover()).toBe(1)
    expect(await fs.readdir(dir)).toEqual([path.basename(file)])
    expect((await fs.readFile(file)).equals(bytes)).toBe(true)
  })

  it('بعد نقل الأصل: يكتمل، ويمكن التراجع عنه', async () => {
    const { o, dir, file, bytes } = await crashAt('afterRecycle')
    expect(await o.recover()).toBe(1)
    expect(await fs.readdir(dir)).toEqual(['هدف.mp4'])
    await o.undo()
    expect((await fs.readFile(file)).equals(bytes)).toBe(true)
    expect(await leftovers(dir)).toEqual([])
  })
})

describe('ملفات خبيثة', () => {
  it('قائمة تشغيل متنكرة في mp4 لا تُفتح ولا تقرأ ملفات أخرى', async () => {
    const { file, dir } = await place('a.mp4', 'secret')
    const segment = path.join(dir, 'seg.ts')
    execFileSync(exe('ffmpeg'), ['-v', 'error', '-i', file, '-t', '4', '-c', 'copy', '-map', '0:v', segment])
    const fakes = {
      hls: `#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\n${path.basename(segment)}\n#EXT-X-ENDLIST\n`,
      concat: `ffconcat version 1.0\nfile '${path.basename(file)}'\n`
    }
    for (const [name, body] of Object.entries(fakes)) {
      const fake = path.join(dir, `${name}.mp4`)
      await fs.writeFile(fake, body)
      await expect(probe(fake)).rejects.toThrow('تعذرت قراءة هذا المقطع')
    }
  })
})
