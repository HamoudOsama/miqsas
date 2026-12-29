import { motion, useReducedMotion } from 'motion/react'
import { useMemo } from 'react'
import { bytes, clipCount } from '../../../shared/format'
import { TRASH_FOLDER } from '../../../shared/names'
import type { Session } from '../App'
import * as I from './icons'
import { Wordmark } from './Wordmark'

const folderName = (p: string): string => p.split(/[\\/]/).filter(Boolean).pop() ?? p

export function Welcome(p: { lastRoot: string | null; busy: boolean; onChoose: () => void; onContinue: () => void }) {
  const rise = (delay: number) => ({
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { delay, type: 'spring' as const, stiffness: 260, damping: 24 }
  })
  return (
    <main className="welcome">
      <Wordmark animated className="hero" />
      <motion.p {...rise(1.2)}>شاهد اللقطة، قصها على المشهد، وسمّها. أو استبعدها.</motion.p>
      <motion.div className="welcome-actions" {...rise(1.32)}>
        {p.lastRoot && (
          <button className="primary big" onClick={p.onContinue} disabled={p.busy} autoFocus>
            <I.Scissors width={30} height={30} />
            <span>أكمل في «<bdi>{folderName(p.lastRoot)}</bdi>»</span>
          </button>
        )}
        <button className={p.lastRoot ? 'chip' : 'primary big'} onClick={p.onChoose} disabled={p.busy} autoFocus={!p.lastRoot}>
          <I.Folder width={p.lastRoot ? 22 : 30} height={p.lastRoot ? 22 : 30} />
          <span>{p.lastRoot ? 'مجلد آخر' : 'اختر مجلد اللقطات'}</span>
        </button>
      </motion.div>
      <motion.p className="hint" {...rise(1.44)}>
        {p.busy ? 'نقرأ المجلد…' : 'يمكنك أيضاً سحب المجلد وإفلاته هنا. نقرأ المجلدات التي بداخله، فمجلد لكل لعبة يناسبنا تماماً.'}
      </motion.p>
    </main>
  )
}

interface FinishProps {
  session: Session
  reviewedBefore: number
  pending: number
  onChoose: () => void
  onOpenTrash: () => void
}

export function Finish(p: FinishProps) {
  const { cut, kept, discarded, savedBytes, toFolder } = p.session
  const nothing = cut + kept + discarded === 0

  if (p.pending || nothing) {
    return (
      <section className="finish">
        <h1>{p.pending ? 'لحظة، نقص الأخير' : p.reviewedBefore ? 'راجعت كل ما هنا' : 'لا لقطات هنا'}</h1>
        <p>
          {p.pending
            ? 'يمكنك إغلاق النافذة، وسنكمل العمل ثم نغلق.'
            : p.reviewedBefore
              ? `سبقت مراجعة ${clipCount(p.reviewedBefore, 'genitive')} في هذا المجلد. إذا سجّلت لقطات جديدة فستظهر هنا عند عودتك.`
              : 'لم نجد مقاطع فيديو في هذا المجلد ولا في المجلدات التي بداخله.'}
        </p>
        <div className="finish-actions">
          <button className="chip" onClick={p.onChoose}><I.Folder />مجلد آخر</button>
        </div>
      </section>
    )
  }

  const saved = bytes(savedBytes)
  return (
    <section className="finish">
      <Scraps />
      <div className="receipt">
        <h1>راجعت كل المقاطع</h1>
        <dl>
          <div><dt>قصصت</dt><dd>{cut}</dd></div>
          <div><dt>أبقيت</dt><dd>{kept}</dd></div>
          <div><dt>استبعدت</dt><dd>{discarded}</dd></div>
          {savedBytes > 0 && <div className="sum"><dt>وفّرت</dt><dd>{saved.value} <small>{saved.unit}</small></dd></div>}
        </dl>
        <motion.strong
          className="stamp"
          initial={{ opacity: 0, scale: 2.2, rotate: -12 }}
          animate={{ opacity: 1, scale: 1, rotate: -12 }}
          transition={{ delay: 0.45, duration: 0.16, ease: 'easeIn' }}
        >
          خلصت
        </motion.strong>
      </div>
      <div className="finish-actions">
        {/* دون تركيز تلقائي، كي لا يغلق Enter المكرر التطبيق فجأة */}
        <button className="primary big done" onClick={() => window.close()}>تم، أغلق مقصاص</button>
        <button className="chip" onClick={p.onChoose}><I.Folder />راجع مجلداً آخر</button>
      </div>
      {savedBytes > 0 && (
        <p className="bin-note">
          {toFolder > 0
            ? `نقلنا ${clipCount(toFolder, 'object')} إلى مجلد «${TRASH_FOLDER}» لأن السلة لا تتسع لذلك أو لا تتوفر على هذا القرص. تتحرر المساحة بحذفه.`
            : 'الملفات الأصلية في سلة المحذوفات، وتتحرر مساحتها بإفراغها.'}{' '}
          <button onClick={p.onOpenTrash}>{toFolder > 0 ? 'افتح المجلد' : 'افتح السلة'}</button>
        </p>
      )}
    </section>
  )
}

/** قصاصات تسقط مرة واحدة عند الانتهاء */
function Scraps() {
  const still = useReducedMotion()
  const bits = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        x: Math.random() * 100,
        w: 10 + Math.random() * 26,
        h: 8 + Math.random() * 16,
        cut: 20 + Math.random() * 60,
        color: ['var(--paper)', 'var(--orange)', 'var(--tape)', 'var(--paper-shade)', 'var(--mat-bright)'][i % 5],
        delay: Math.random() * 0.5,
        spin: (Math.random() - 0.5) * 900,
        drift: (Math.random() - 0.5) * 160
      })),
    []
  )
  if (still) return null
  return (
    <div className="scraps" aria-hidden="true">
      {bits.map((b, i) => (
        <motion.i
          key={i}
          style={{ left: `${b.x}%`, width: b.w, height: b.h, background: b.color, clipPath: `polygon(0 0,100% ${b.cut / 3}%,${b.cut}% 100%)` }}
          initial={{ y: -60, x: 0, rotate: 0 }}
          animate={{ y: '105vh', x: b.drift, rotate: b.spin }}
          transition={{ duration: 1.9 + (i % 7) * 0.18, delay: b.delay, ease: [0.3, 0.1, 0.8, 0.7] }}
        />
      ))}
    </div>
  )
}
