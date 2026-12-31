import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { HistoryItem, MediaInfo, OpKind, Selection, Totals, CutMode } from '../../shared/types'
import { cleanName, TEMP_PREFIX } from '../../shared/names'
import { Disposer, guardPath } from './disposer'
import { UserError } from './errors'
import { applyTimes, exists, moveUnique, readTimes, retry } from './fsx'
import { cut, planCut, verify } from './media'
import type { OpRecord, Store } from './store'

/** إن لم يحرّك المستخدم الطرفين فلا حاجة لإعادة كتابة الملف، تكفي إعادة تسميته */
const EDGE = 0.05

export interface CutInput {
  file: string
  root: string
  /** حجم الملف لحظة عرضه، لنكتشف أي تغيير من الخارج */
  size: number
  name: string
  selection: Selection
  mode: CutMode
  info: MediaInfo
}

export class Operations {
  constructor(
    private readonly store: Store,
    private readonly disposer: Disposer
  ) {}

  async commit(input: CutInput, onProgress: (ratio: number) => void = () => {}): Promise<OpRecord> {
    const name = cleanName(input.name)
    if (!name) throw new UserError('اكتب اسماً للمقطع أولاً.')
    const { start, end } = input.selection
    const { duration } = input.info
    if (!(end - start >= 0.2)) throw new UserError('المشهد المحدد قصير جداً.')
    await this.assertUnchanged(input.file, input.size)
    if (start <= EDGE && end >= duration - EDGE) return this.rename(input, name)
    return this.cut(input, name, onProgress)
  }

  private async rename(input: CutInput, name: string): Promise<OpRecord> {
    const op = await this.begin('rename', input.file, input.root, { name, selection: null, phase: 'placing' })
    const { dir, ext, name: current } = path.parse(input.file)
    const final = name === current ? input.file : await moveUnique(input.file, dir, name, ext).catch((e) => this.abort(op, e))
    op.output = { path: final, size: op.original.size }
    return this.finish(op, { kept: 1 })
  }

  private async cut(input: CutInput, name: string, onProgress: (r: number) => void): Promise<OpRecord> {
    const { file, root, info, selection } = input
    const { dir, ext } = path.parse(file)
    const plan = await planCut(file, info, selection.start, selection.end, input.mode)
    await this.assertSpace(dir, input.size * ((plan.end - plan.start) / info.duration))

    const temp = path.join(dir, `${TEMP_PREFIX}${randomBytes(5).toString('hex')}${ext}`)
    const op = await this.begin('cut', file, root, { name, selection, phase: 'writing', temp })
    try {
      await cut(file, temp, info, plan, (r) => onProgress(r * 0.9))
      await verify(temp, info, plan)
      await applyTimes(temp, op.original.times)
      op.output = { path: '', size: (await fs.stat(temp)).size }
      await this.assertUnchanged(file, input.size)
    } catch (e) {
      await fs.rm(temp, { force: true }).catch(() => {}) // نسختنا الناقصة؛ الأصل في مكانه
      return this.abort(op, e)
    }
    onProgress(0.94)

    op.guard = guardPath(dir)
    op.phase = 'disposing'
    await this.store.putOp(op)
    try {
      op.disposal = await this.disposer.dispose(file, root, op.guard)
    } catch (e) {
      if (await exists(file)) {
        await fs.rm(temp, { force: true }).catch(() => {})
        return this.abort(op, e)
      }
      throw e
    }
    op.phase = 'placing'
    await this.store.putOp(op)
    onProgress(0.98)
    return this.place(op)
  }

  /** الخطوة الأخيرة، ويكملها الاسترداد أيضاً إن انقطع التطبيق قبلها */
  private async place(op: OpRecord): Promise<OpRecord> {
    const { dir, ext } = path.parse(op.original.path)
    const final = await moveUnique(op.temp!, dir, op.name, ext)
    // يعيد NTFS أحياناً تاريخ إنشاء ملف سابق حمل الاسم نفسه، فنثبت التاريخ بعد التسمية
    await applyTimes(final, op.original.times).catch(() => {})
    const size = (await fs.stat(final)).size
    op.output = { path: final, size }
    op.savedBytes = op.original.size - size
    return this.finish(op, { cut: 1, savedBytes: op.savedBytes })
  }

  async discard(file: string, root: string, size: number): Promise<OpRecord> {
    await this.assertUnchanged(file, size)
    const op = await this.begin('discard', file, root, {
      name: path.parse(file).name,
      selection: null,
      phase: 'disposing',
      guard: guardPath(path.dirname(file))
    })
    try {
      op.disposal = await this.disposer.dispose(file, root, op.guard)
    } catch (e) {
      return this.abort(op, e)
    }
    op.savedBytes = op.original.size
    return this.finish(op, { discarded: 1, savedBytes: op.savedBytes })
  }

  async keep(file: string, root: string): Promise<OpRecord> {
    const op = await this.begin('keep', file, root, {
      name: path.parse(file).name,
      selection: null,
      phase: 'placing'
    })
    op.output = { path: file, size: op.original.size }
    return this.finish(op, { kept: 1 })
  }

  /** قرارات هذا المجلد التي لم يُتراجع عنها، الأحدث أولاً */
  async history(root: string): Promise<HistoryItem[]> {
    const ops = this.store.ops.filter((o) => o.phase === 'done' && o.root === root).reverse()
    return Promise.all(
      ops.map(async (o) => {
        const file = o.kind === 'discard' ? o.disposal?.path : o.output?.path
        return {
          id: o.id,
          kind: o.kind,
          title: o.output ? path.parse(o.output.path).name : o.name,
          size: o.output?.size ?? o.original.size,
          at: o.at,
          available: !!file && (await exists(file))
        }
      })
    )
  }

  /** يعيد الأصل كما كان، ويعيد مساره بعد الاستعادة. دون معرّف يتراجع عن آخر قرار */
  async undo(id?: string): Promise<{ op: OpRecord; file: string }> {
    const op = id ? this.store.doneOp(id) : this.store.lastUndoable()
    if (!op) throw new UserError('لا يوجد ما يمكن التراجع عنه.')
    const { original, output } = op
    let file = original.path

    if (op.kind === 'cut' || op.kind === 'discard') {
      // نتأكد من وجود الأصل قبل أن نلمس المقطع الناتج
      if (!op.disposal || !(await exists(op.disposal.path))) {
        op.phase = 'undone' // لا سبيل إليه بعد الآن، فلا نعلّق التراجع عما قبله
        await this.store.putOp(op)
        throw new UserError(
          `لم يعد أصل «${path.parse(original.path).name}» في سلة المحذوفات، فلا يمكن التراجع عنه.`
        )
      }
      op.phase = 'undoing'
      await this.store.putOp(op)
      if (output && (await exists(output.path))) {
        this.store.unmark(output.path)
        await this.disposer.dispose(output.path, op.root)
      }
      file = await this.disposer.restore(op.disposal, original.path)
      await applyTimes(file, original.times).catch(() => {})
      this.store.addTotals({ [op.kind === 'cut' ? 'cut' : 'discarded']: -1, savedBytes: -op.savedBytes })
    } else {
      if (output) {
        if (!(await exists(output.path))) {
          op.phase = 'undone'
          await this.store.putOp(op)
          throw new UserError('لم يعد المقطع في مكانه، فلا يمكن التراجع عنه.')
        }
        this.store.unmark(output.path)
        if (output.path !== original.path) {
          const { dir, name, ext } = path.parse(original.path)
          file = await moveUnique(output.path, dir, name, ext)
        }
      }
      this.store.addTotals({ kept: -1 })
    }
    op.phase = 'undone'
    await this.store.putOp(op)
    return { op, file }
  }

  /** يكمل ما انقطع بإغلاق مفاجئ أو انطفاء الجهاز، أو يلغيه والأصل سليم */
  async recover(): Promise<number> {
    let count = 0
    for (const op of [...this.store.ops]) {
      if (op.phase === 'done' || op.phase === 'undone') continue
      count++
      try {
        await this.recoverOne(op)
      } catch {
        // القرص غير موصول مثلاً: نُبقي السجل لمحاولة لاحقة
        count--
      }
    }
    return count
  }

  private async recoverOne(op: OpRecord): Promise<void> {
    const { original } = op
    // إن كان القرص الخارجي مفصولاً يبدو كل شيء «محذوفاً»، فلا نستنتج شيئاً
    await fs.access(path.dirname(original.path))

    if (op.phase === 'undoing') {
      if (op.disposal && (await exists(op.disposal.path))) await this.disposer.restore(op.disposal, original.path)
      op.phase = 'undone'
      this.store.addTotals({ [op.kind === 'cut' ? 'cut' : 'discarded']: -1, savedBytes: -op.savedBytes })
      return this.store.putOp(op)
    }

    const originalInPlace = await exists(original.path)
    const guarded = op.guard ? await exists(op.guard) : false
    if (op.phase === 'disposing' && guarded) {
      if (originalInPlace) await retry(() => fs.unlink(op.guard!))
      else op.disposal = await this.disposer.toFolder(op.guard!, op.root, original.path)
    }
    const tempReady = op.temp ? await exists(op.temp) : false

    if (op.kind === 'cut' && op.phase !== 'writing' && !originalInPlace && tempReady) {
      await this.place(op)
      return
    }
    if (op.kind === 'discard' && !originalInPlace) {
      op.savedBytes = original.size
      await this.finish(op, { discarded: 1, savedBytes: original.size })
      return
    }
    // الأصل في مكانه: النسخة المؤقتة لا قيمة لها
    if (tempReady && originalInPlace) await fs.rm(op.temp!, { force: true })
    await this.store.dropOp(op)
  }

  private async begin(
    kind: OpKind,
    file: string,
    root: string,
    rest: Pick<OpRecord, 'name' | 'selection' | 'phase'> & Partial<OpRecord>
  ): Promise<OpRecord> {
    const op: OpRecord = {
      id: randomBytes(8).toString('hex'),
      kind,
      at: Date.now(),
      root,
      original: { path: file, size: (await fs.stat(file)).size, times: await readTimes(file) },
      savedBytes: 0,
      ...rest
    }
    await this.store.putOp(op)
    return op
  }

  private async finish(op: OpRecord, delta: Partial<Totals>): Promise<OpRecord> {
    if (op.output?.path) await this.store.markReviewed(op.output.path)
    op.phase = 'done'
    delete op.temp
    delete op.guard
    this.store.addTotals(delta)
    await this.store.putOp(op)
    return op
  }

  private async abort(op: OpRecord, error: unknown): Promise<never> {
    await this.store.dropOp(op)
    throw error
  }

  private async assertUnchanged(file: string, size: number): Promise<void> {
    const s = await fs.stat(file)
    if (s.size !== size) throw new UserError('تغيّر الملف منذ عرضه، وقد يكون ما زال قيد التسجيل. حدّث القائمة ثم أعد المحاولة.')
  }

  private async assertSpace(dir: string, estimate: number): Promise<void> {
    const s = await fs.statfs(dir).catch(() => null)
    if (s && s.bavail * s.bsize < estimate * 1.1 + 32 * 1024 * 1024) {
      throw new UserError('لا توجد مساحة كافية على القرص لكتابة المقطع الجديد. أفرغ سلة المحذوفات ثم أعد المحاولة.')
    }
  }
}
