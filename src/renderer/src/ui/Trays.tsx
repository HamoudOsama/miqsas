import { AnimatePresence, motion } from 'motion/react'
import { bytes, clipCount } from '../../../shared/format'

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

export function FolderTray({ count, ref, onOpen }: { count: number; ref: React.Ref<SVGSVGElement>; onOpen: () => void }) {
  return (
    <button className="tray" onMouseDown={(e) => e.preventDefault()} onClick={onOpen} title="المقاطع المحفوظة">
      <svg ref={ref} viewBox="0 0 22 16" className="tray-art" shapeRendering="crispEdges" aria-hidden="true">
        {count ? <><path d="M1 0h7v1h-7zM1 1h8v1h-8zM1 2h19v1h-19zM1 3h1v1h-1zM19 3h1v1h-1zM1 4h1v1h-1zM19 4h1v1h-1zM0 15h20v1h-20z" fill="var(--tape-deep)" /><path d="M0 5h22v1h-22zM0 6h22v1h-22zM0 7h22v1h-22zM0 8h22v1h-22zM0 9h22v1h-22zM0 10h22v1h-22zM0 11h22v1h-22zM0 12h22v1h-22zM0 13h22v1h-22zM0 14h21v1h-21z" fill="var(--tape)" /><path d="M2 3h17v1h-17zM2 4h17v1h-17z" fill="var(--paper)" /></> : <><path d="M1 0h7v1h-7zM1 1h8v1h-8zM1 2h19v1h-19zM1 3h19v1h-19zM1 4h19v1h-19zM0 15h20v1h-20z" fill="var(--tape-deep)" /><path d="M0 5h22v1h-22zM0 6h22v1h-22zM0 7h22v1h-22zM0 8h22v1h-22zM0 9h22v1h-22zM0 10h22v1h-22zM0 11h22v1h-22zM0 12h22v1h-22zM0 13h22v1h-22zM0 14h21v1h-21z" fill="var(--tape)" /></>}
      </svg>
      <span className="tray-label"><b><Tally value={count} /></b> محفوظ</span>
    </button>
  )
}

export function BasketTray({ count, ref, onOpen }: { count: number; ref: React.Ref<SVGSVGElement>; onOpen: () => void }) {
  return (
    <button className="tray" onMouseDown={(e) => e.preventDefault()} onClick={onOpen} title="المقاطع المستبعدة">
      <svg ref={ref} viewBox="0 0 22 15" className="tray-art" shapeRendering="crispEdges" aria-hidden="true">
        {count > 0 && <><path d="M7 0h4v1h-4zM5 1h6v1h-6zM3 2h8v1h-8zM2 3h9v1h-9z" fill="var(--paper)" /><path d="M14 0h4v1h-4zM13 1h7v1h-7zM12 2h9v1h-9zM11 3h8v1h-8z" fill="var(--orange)" /></>}
        <g transform="translate(0 4)"><path d="M0 0h22v1h-22zM0 1h22v1h-22z" fill="var(--mat-line)" /><path d="M0 2h22v1h-22zM1 3h4v1h-4zM7 3h3v1h-3zM12 3h3v1h-3zM17 3h4v1h-4zM1 4h4v1h-4zM7 4h3v1h-3zM12 4h3v1h-3zM17 4h4v1h-4zM1 5h4v1h-4zM7 5h3v1h-3zM12 5h3v1h-3zM17 5h4v1h-4zM1 6h4v1h-4zM7 6h3v1h-3zM12 6h3v1h-3zM17 6h4v1h-4zM1 7h4v1h-4zM7 7h3v1h-3zM12 7h3v1h-3zM17 7h4v1h-4zM1 8h4v1h-4zM7 8h3v1h-3zM12 8h3v1h-3zM17 8h4v1h-4zM2 9h18v1h-18zM2 10h18v1h-18z" fill="var(--mat-bright)" /></g>
      </svg>
      <span className="tray-label"><b><Tally value={count} /></b> مستبعد</span>
    </button>
  )
}

export function Saved({ value }: { value: number }) {
  if (value <= 0) return null
  const b = bytes(value)
  return (
    <div className="saved" title="الفرق بين حجم المقاطع قبل المراجعة وبعدها. تتحرر المساحة فعلياً عند إفراغ سلة المحذوفات.">
      <b><Tally value={b.value} /> {b.unit}</b>
      <span>وفّرتها</span>
    </div>
  )
}

/** أزرار الجانبين لا تأخذ التركيز بالفأرة، كي لا تكرر المسافة أو Enter ضغطها */
export function TrashButton({ toFolder, onOpen }: { toFolder: boolean; onOpen: () => void }) {
  return (
    <button className="tray" onMouseDown={(e) => e.preventDefault()} onClick={onOpen} title={toFolder ? 'افتح مجلد المستبعدات' : 'افتح سلة المحذوفات'}>
      <svg viewBox="0 0 22 19" className="tray-art" shapeRendering="crispEdges" aria-hidden="true">
        <path fill="var(--red-deep)" d="M8 0h6v1h-6zM8 1h1v1h-1zM13 1h1v1h-1z" />
        <path fill="var(--red-light)" d="M2 2h18v2h-18z" />
        <path fill="var(--red-deep)" d="M2 4h18v1h-18z" />
        <path fill="var(--red)" d="M3 5h16v2h-16zM3 7h3v8h-3zM8 7h2v8h-2zM12 7h2v8h-2zM16 7h3v8h-3zM3 15h16v2h-16zM4 17h14v1h-14z" />
        <path fill="var(--red-deep)" d="M4 18h14v1h-14z" />
      </svg>
      <span className="tray-label">القمامة</span>
    </button>
  )
}

export function UndoButton({ label, busy, onUndo }: { label: string | null; busy: boolean; onUndo: () => void }) {
  return (
    <button className="tray" onMouseDown={(e) => e.preventDefault()} onClick={onUndo} disabled={!label || busy} title={label ? `تراجع عن ${label} (Ctrl+Z)` : 'لا يوجد ما يُتراجع عنه'}>
      <svg viewBox="0 0 22 16" className="tray-art" shapeRendering="crispEdges" aria-hidden="true">
        <path fill="var(--tape-deep)" d="M6 0h2v1h-2zM5 1h3v1h-3zM4 2h4v1h-4zM3 3h5v1h-5zM2 4h6v1h-6zM1 5h7v1h-7zM2 6h6v1h-6zM3 7h5v1h-5zM4 8h4v1h-4zM5 9h3v1h-3zM6 10h2v1h-2zM8 4h9v1h-9zM8 5h11v1h-11zM8 6h12v1h-12zM17 7h4v1h-4zM18 8h3v3h-3zM17 11h4v1h-4zM9 12h11v1h-11zM9 13h10v1h-10zM9 14h8v1h-8z" transform="translate(0 1)"/>
        <path fill="var(--tape)" d="M6 0h2v1h-2zM5 1h3v1h-3zM4 2h4v1h-4zM3 3h5v1h-5zM2 4h6v1h-6zM1 5h7v1h-7zM2 6h6v1h-6zM3 7h5v1h-5zM4 8h4v1h-4zM5 9h3v1h-3zM6 10h2v1h-2zM8 4h9v1h-9zM8 5h11v1h-11zM8 6h12v1h-12zM17 7h4v1h-4zM18 8h3v3h-3zM17 11h4v1h-4zM9 12h11v1h-11zM9 13h10v1h-10zM9 14h8v1h-8z" />
      </svg>
      <span className="tray-label">تراجع</span>
    </button>
  )
}
