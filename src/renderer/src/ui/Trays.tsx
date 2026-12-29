import { AnimatePresence, motion } from 'motion/react'
import { bytes, clipCount } from '../../../shared/format'
import { Bin, Undo } from './icons'

/** رقم يتدحرج عند تغيره */
export function Tally({ value }: { value: number | string }) {
  return (
    <span className="tally">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: '70%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '-70%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 32 }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export function Pile({ left, onOpen }: { left: number; onOpen: () => void }) {
  const sheets = Math.min(5, left)
  return (
    <button className="tray pile" onClick={onOpen} title="كل المقاطع الباقية (Q)" aria-label={`الباقي: ${clipCount(left)}. افتح القائمة`}>
      <span className="pile-art">
        {Array.from({ length: Math.max(1, sheets) }, (_, i) => (
          <motion.span
            key={i}
            className={left ? 'sheet' : 'sheet empty'}
            initial={false}
            animate={{ rotate: [-7, 5, -3, 8, 0][i % 5] * (i === sheets - 1 ? 0.25 : 1), y: -i * 5, x: [3, -4, 2, 4, 0][i % 5] }}
          />
        ))}
        <strong><Tally value={left} /></strong>
      </span>
      <span className="tray-label">بعد هذا</span>
    </button>
  )
}

export function FolderTray({ count, ref }: { count: number; ref: React.Ref<SVGSVGElement> }) {
  return (
    <div className="tray">
      <svg ref={ref} viewBox="0 0 22 16" className="tray-art" shapeRendering="crispEdges" aria-hidden="true">
        {count ? <><path d="M1 0h7v1h-7zM1 1h8v1h-8zM1 2h19v1h-19zM1 3h1v1h-1zM19 3h1v1h-1zM1 4h1v1h-1zM19 4h1v1h-1zM0 15h20v1h-20z" fill="var(--tape-deep)" /><path d="M0 5h22v1h-22zM0 6h22v1h-22zM0 7h22v1h-22zM0 8h22v1h-22zM0 9h22v1h-22zM0 10h22v1h-22zM0 11h22v1h-22zM0 12h22v1h-22zM0 13h22v1h-22zM0 14h21v1h-21z" fill="var(--tape)" /><path d="M2 3h17v1h-17zM2 4h17v1h-17z" fill="var(--paper)" /></> : <><path d="M1 0h7v1h-7zM1 1h8v1h-8zM1 2h19v1h-19zM1 3h19v1h-19zM1 4h19v1h-19zM0 15h20v1h-20z" fill="var(--tape-deep)" /><path d="M0 5h22v1h-22zM0 6h22v1h-22zM0 7h22v1h-22zM0 8h22v1h-22zM0 9h22v1h-22zM0 10h22v1h-22zM0 11h22v1h-22zM0 12h22v1h-22zM0 13h22v1h-22zM0 14h21v1h-21z" fill="var(--tape)" /></>}
      </svg>
      <span className="tray-label"><b><Tally value={count} /></b> محفوظ</span>
    </div>
  )
}

export function BasketTray({ count, ref }: { count: number; ref: React.Ref<SVGSVGElement> }) {
  return (
    <div className="tray">
      <svg ref={ref} viewBox="0 0 22 15" className="tray-art" shapeRendering="crispEdges" aria-hidden="true">
        {count > 0 && <><path d="M7 0h4v1h-4zM5 1h6v1h-6zM3 2h8v1h-8zM2 3h9v1h-9z" fill="var(--paper)" /><path d="M14 0h4v1h-4zM13 1h7v1h-7zM12 2h9v1h-9zM11 3h8v1h-8z" fill="var(--orange)" /></>}
        <g transform="translate(0 4)"><path d="M0 0h22v1h-22zM0 1h22v1h-22z" fill="var(--mat-line)" /><path d="M0 2h22v1h-22zM1 3h4v1h-4zM7 3h3v1h-3zM12 3h3v1h-3zM17 3h4v1h-4zM1 4h4v1h-4zM7 4h3v1h-3zM12 4h3v1h-3zM17 4h4v1h-4zM1 5h4v1h-4zM7 5h3v1h-3zM12 5h3v1h-3zM17 5h4v1h-4zM1 6h4v1h-4zM7 6h3v1h-3zM12 6h3v1h-3zM17 6h4v1h-4zM1 7h4v1h-4zM7 7h3v1h-3zM12 7h3v1h-3zM17 7h4v1h-4zM1 8h4v1h-4zM7 8h3v1h-3zM12 8h3v1h-3zM17 8h4v1h-4zM2 9h18v1h-18zM2 10h18v1h-18z" fill="var(--mat-bright)" /></g>
      </svg>
      <span className="tray-label"><b><Tally value={count} /></b> مستبعد</span>
    </div>
  )
}

export function Saved({ value }: { value: number }) {
  if (value <= 0) return null
  const b = bytes(value)
  return (
    <div className="saved" title="الفرق بين حجم المقاطع قبل المراجعة وبعدها. تتحرر المساحة فعلياً عند إفراغ سلة المحذوفات.">
      <span className="saved-number"><Tally value={b.value} /> <small>{b.unit}</small></span>
      <span className="tray-label">وفّرتها</span>
    </div>
  )
}

/** زرّا السلة والتراجع تحت العدّادات. لا يأخذان التركيز، كي لا تكرر المسافة أو Enter ضغطهما */
export function SideActions(p: { toFolder: boolean; undoLabel: string | null; undoing: boolean; onOpenTrash: () => void; onUndo: () => void }) {
  const bin = p.toFolder ? 'افتح مجلد المستبعدات' : 'افتح سلة المحذوفات'
  return (
    <div className="side-actions" onMouseDown={(e) => e.preventDefault()}>
      <button className="chip danger" onClick={p.onOpenTrash} title={bin} aria-label={bin}><Bin /></button>
      <button className="chip" onClick={p.onUndo} disabled={!p.undoLabel || p.undoing} title={p.undoLabel ? `تراجع عن ${p.undoLabel} (Ctrl+Z)` : 'لا يوجد ما يُتراجع عنه'} aria-label="تراجع عن آخر قرار"><Undo /></button>
    </div>
  )
}
