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

export function FolderTray({ count, ref }: { count: number; ref: React.Ref<SVGSVGElement> }) {
  return (
    <div className="tray">
      <svg ref={ref} viewBox="0 0 120 92" className="tray-art" aria-hidden="true">
        <path d="M6 10h38l9 11h59v63H6z" fill="var(--tape-deep)" />
        <motion.path
          d="M20 18h74v40H20z"
          fill="var(--paper)"
          initial={false}
          animate={{ y: count ? 0 : 26 }}
          transition={{ type: 'spring', stiffness: 300, damping: 18 }}
        />
        <path d="M2 34h116v42L106 88H2z" fill="var(--tape)" />
        <path d="M118 76 106 88V76z" fill="var(--tape-deep)" />
      </svg>
      <span className="tray-label"><b><Tally value={count} /></b> محفوظ</span>
    </div>
  )
}

export function BasketTray({ count, ref }: { count: number; ref: React.Ref<SVGSVGElement> }) {
  const scraps = [
    'M24 34 44 20l14 12-8 12z', 'M52 30 68 14l18 14-12 16z', 'M76 32l18-8 6 14-16 8z', 'M36 26 54 8l10 20z', 'M66 20 84 6l8 20z'
  ]
  return (
    <div className="tray">
      <svg ref={ref} viewBox="0 0 120 100" className="tray-art" aria-hidden="true">
        {scraps.map((d, i) => (
          <motion.path
            key={d}
            d={d}
            fill={['var(--paper)', 'var(--paper-shade)', 'var(--orange-light)', 'var(--paper)', 'var(--tape)'][i]}
            initial={false}
            animate={{ y: count > i ? 0 : 34, opacity: count > i ? 1 : 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 15 }}
          />
        ))}
        <path d="M14 36h92L96 96H24z" fill="var(--mat-bright)" />
        <path d="M14 36h92l-1.6 10H15.6z" fill="var(--mat-line)" />
        <path d="M34 54h7l3 32h-7zM56.500 54h7v32h-7zM79 54h7l-3 32h-7z" fill="var(--mat)" />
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
