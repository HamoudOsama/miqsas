import { motion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { bytes, clipCount } from '../../../shared/format'
import type { Clip, HistoryItem, Settings, SortOrder } from '../../../shared/types'
import * as I from './icons'

function Sheet({ title, side, onClose, children }: { title: string; side?: 'right' | 'left'; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const away = side === 'left' ? '-100%' : '100%'
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    return () => before?.isConnected ? before.focus() : undefined
  }, [])
  const trap = (e: React.KeyboardEvent): void => {
    if (e.key !== 'Tab') return
    const all = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input,select')].filter((x) => x.offsetParent)
    const first = all[0]
    const last = all[all.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
      e.preventDefault()
      last?.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first?.focus()
    }
  }
  return (
    <motion.div className={side ? `veil-page side-page ${side}` : 'veil-page'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        ref={box}
        className={side ? 'sheet-panel drawer' : 'sheet-panel'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={trap}
        initial={side ? { x: away } : { y: 40, rotate: -1.5 }}
        animate={side ? { x: 0 } : { y: 0, rotate: 0 }}
        exit={side ? { x: away } : { y: 30 }}
        transition={{ type: 'spring', stiffness: 340, damping: 32 }}
      >
        <header>
          <h2>{title}</h2>
          <button className="ghost ink" onClick={onClose} aria-label="إغلاق"><I.Close /></button>
        </header>
        {children}
      </motion.div>
    </motion.div>
  )
}

const SORTS: [SortOrder, string][] = [['newest', 'الأحدث'], ['oldest', 'الأقدم'], ['largest', 'الأكبر']]
const DATE = new Intl.DateTimeFormat('ar-u-nu-latn-ca-gregory', { day: 'numeric', month: 'long' })

export function Queue(p: {
  clips: Clip[]
  currentId: string | null
  root: { root: string; name: string }
  sort: SortOrder
  busy: boolean
  onSort: (s: SortOrder) => void
  onPick: (id: string) => void
  onChoose: () => void
  onRefresh: () => void
  onClose: () => void
}) {
  const groups = new Map<string, Clip[]>()
  for (const c of p.clips) groups.set(c.folder, [...(groups.get(c.folder) ?? []), c])
  const total = bytes(p.clips.reduce((n, c) => n + c.size, 0))
  return (
    <Sheet title="المقاطع الباقية" side="right" onClose={p.onClose}>
      <div className="queue-tools">
        <p>{clipCount(p.clips.length)}{p.clips.length > 0 && <>، بحجم {total.value} {total.unit}</>}</p>
        <div className="segmented" role="group" aria-label="ترتيب المقاطع">
          {SORTS.map(([k, label]) => (
            <button key={k} aria-pressed={p.sort === k} onClick={() => p.onSort(k)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="queue-list">
        {[...groups].map(([folder, clips]) => (
          <section key={folder}>
            {(groups.size > 1 || folder) && <h3><bdi>{folder || p.root.name}</bdi><span>{clips.length}</span></h3>}
            {clips.map((c) => {
              const b = bytes(c.size)
              return (
                <button key={c.id} className="row" aria-current={c.id === p.currentId} onClick={() => p.onPick(c.id)}>
                  <bdi>{c.title}</bdi>
                  <span>{DATE.format(c.mtimeMs)}، {b.value} {b.unit}</span>
                </button>
              )
            })}
          </section>
        ))}
        {!p.clips.length && <p className="none">راجعت كل المقاطع.</p>}
      </div>
      <footer>
        <button className="chip ink" onClick={p.onRefresh} disabled={p.busy}><I.Refresh />حدّث</button>
        <button className="chip ink" onClick={p.onChoose}><I.Folder />مجلد آخر</button>
      </footer>
    </Sheet>
  )
}

/** ما حُفظ أو استُبعد من هذا المجلد، في هذه الجلسة وما قبلها */
export function History(p: { kind: 'saved' | 'out'; since: number; /** يتغير مع كل قرار يكتمل */ version: number; busy: boolean; onRestore: (id: string) => void; onClose: () => void }) {
  const [items, setItems] = useState<HistoryItem[] | null>(null)
  const out = p.kind === 'out'
  useEffect(() => {
    let alive = true
    void window.api.history().then((all) => alive && setItems(all.filter((x) => (x.kind === 'discard') === out)))
    return () => {
      alive = false
    }
  }, [out, p.version])
  const total = bytes((items ?? []).reduce((n, x) => n + x.size, 0))
  const groups: [string, HistoryItem[]][] = [
    ['هذه الجلسة', (items ?? []).filter((x) => x.at >= p.since)],
    ['قبلها', (items ?? []).filter((x) => x.at < p.since)]
  ]
  return (
    <Sheet title={out ? 'المستبعدة' : 'المحفوظة'} side="left" onClose={p.onClose}>
      <div className="queue-tools">
        {!!items?.length && <p>{clipCount(items.length)}، بحجم {total.value} {total.unit}</p>}
      </div>
      <div className="queue-list">
        {groups.map(([name, list]) => list.length > 0 && (
          <section key={name}>
            <h3>{name}<span>{list.length}</span></h3>
            {list.map((x) => {
              const b = bytes(x.size)
              const text = (
                <>
                  <bdi title={x.title}>{x.title}</bdi>
                  <span>{x.available ? `${DATE.format(x.at)}، ${b.value} ${b.unit}` : out ? 'لم يعد في السلة' : 'لم يعد في مكانه'}</span>
                </>
              )
              return out ? (
                <div key={x.id} className="row past">
                  <div>{text}</div>
                  {x.available && <button className="chip ink" disabled={p.busy} onClick={() => p.onRestore(x.id)} aria-label={`استرجاع ${x.title}`}>استرجاع</button>}
                </div>
              ) : (
                <button key={x.id} className="row" disabled={!x.available} title="أظهره في مجلده" onClick={() => window.api.showOutput(x.id)}>{text}</button>
              )
            })}
          </section>
        ))}
        {items?.length === 0 && <p className="none">{out ? 'لم تستبعد شيئاً من هذا المجلد.' : 'لم تحفظ شيئاً من هذا المجلد بعد.'}</p>}
      </div>
    </Sheet>
  )
}

export function SettingsPanel(p: { settings: Settings; version: string; onChange: (s: Partial<Settings>) => void; onClose: () => void }) {
  const { settings } = p
  return (
    <Sheet title="الإعدادات" onClose={p.onClose}>
      <fieldset className="choices">
        <legend>طريقة القص</legend>
        <label className={settings.cutMode === 'fast' ? 'on' : ''}>
          <input type="radio" name="mode" checked={settings.cutMode === 'fast'} onChange={() => p.onChange({ cutMode: 'fast' })} />
          <b>سريع</b>
          <span>ينسخ المشهد بجودته الأصلية في لحظات. قد يبدأ قبل موضعك بثانية أو أكثر قليلاً، وتظهر لك هذه الزيادة على الشريط.</span>
        </label>
        <label className={settings.cutMode === 'precise' ? 'on' : ''}>
          <input type="radio" name="mode" checked={settings.cutMode === 'precise'} onChange={() => p.onChange({ cutMode: 'precise' })} />
          <b>دقيق</b>
          <span>يبدأ من موضعك تماماً. يعيد ترميز الصورة، فيستغرق وقتاً أطول. الصوت لا يتغير.</span>
        </label>
      </fieldset>
      <label className="switch">
        <span><b>أصوات المقص والورق</b></span>
        <input type="checkbox" role="switch" checked={settings.sounds} onChange={(e) => p.onChange({ sounds: e.target.checked })} />
        <i />
      </label>
      <p className="about">مقصاص، الإصدار <bdi>{p.version}</bdi></p>
    </Sheet>
  )
}

const KEYS: [string, [string[], string][]][] = [
  ['المشاهدة', [
    [['مسافة'], 'تشغيل وإيقاف'],
    [['←', '→'], '5 ثوانٍ، ومع Shift ثانية'],
    [[',', '.'], 'إطار واحد'],
    [['X'], 'السرعة'],
    [['M'], 'كتم الصوت'],
    [['F'], 'تكبير المقطع']
  ]],
  ['تحديد المشهد', [
    [['I'], 'البداية هنا'],
    [['O'], 'النهاية هنا'],
    [['1', '2', '3'], 'آخر 15 أو 30 أو 60 ثانية'],
    [['عجلة الفأرة'], 'كبّر الشريط']
  ]],
  ['القرار', [
    [['Enter'], 'اكتب الاسم، ثم Enter لتقصها'],
    [['Delete'], 'استبعده'],
    [['K'], 'أبقه كما هو'],
    [['S'], 'لاحقاً'],
    [['Ctrl', 'Z'], 'تراجع'],
    [['Q'], 'المقاطع الباقية']
  ]]
]

export function Shortcuts({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="اختصارات لوحة المفاتيح" onClose={onClose}>
      <div className="keys">
        {KEYS.map(([group, rows]) => (
          <section key={group}>
            <h3>{group}</h3>
            <dl>
              {rows.map(([k, what]) => (
                <div key={what}>
                  <dt dir="ltr">{k.map((x) => <kbd key={x}>{x}</kbd>)}</dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="about">تعمل الاختصارات ولوحة المفاتيح بالعربية أو بالإنجليزية.</p>
    </Sheet>
  )
}
