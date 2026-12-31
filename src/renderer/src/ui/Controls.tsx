import { useEffect, useRef, useState } from 'react'
import { crumb } from '../lib/fx'
import { ShearsArt } from './Shears'

/** لا تأخذ التركيز بالفأرة، فتبقى المسافة للتشغيل والأسهم للتنقل */
const calm = (e: React.MouseEvent): void => e.preventDefault()

const STEP = 0.02

/** شريط لاصق على حافة الصورة، يقصّره المقص كلما نزل */
export function VolumeTape({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [snips, setSnips] = useState(0)
  const [cutting, setCutting] = useState(false)
  const live = useRef(value)
  live.current = value

  useEffect(() => {
    if (!snips) return
    setCutting(true)
    const t = setTimeout(() => setCutting(false), 140)
    return () => clearTimeout(t)
  }, [snips])

  const set = (to: number): void => {
    const v = Math.min(1, Math.max(0, Math.round(to / STEP) * STEP))
    if (Math.abs(v - live.current) < STEP / 2) return
    if (v < live.current && box.current) crumb(box.current, 1 - live.current)
    live.current = v
    setSnips((n) => n + 1)
    onChange(v)
  }
  const drag = (e: React.PointerEvent): void => {
    const r = box.current!.getBoundingClientRect()
    set((r.bottom - e.clientY) / r.height)
  }

  return (
    <div
      ref={box}
      className="volume"
      role="slider"
      tabIndex={0}
      aria-label="مستوى الصوت"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      title="الصوت: اسحب المقص، وM للكتم"
      style={{ '--v': value } as React.CSSProperties}
      onMouseDown={calm}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag(e)
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e)}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowUp' ? 0.06 : e.key === 'ArrowDown' ? -0.06 : 0
        if (!d) return
        e.preventDefault()
        set(live.current + d)
      }}
    >
      <i className="volume-guide" />
      <i className="volume-tape" />
      <svg className={cutting && snips % 2 ? 'volume-shears closed' : 'volume-shears'} viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
        <ShearsArt to="down" fill="var(--paper)" pin="var(--orange)" />
      </svg>
    </div>
  )
}

export const SPEEDS = [1, 1.5, 2, 4]
export const nextSpeed = (s: number): number => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]

/** لفة شريط: كلما سُحب منها زادت السرعة، وتدور مع التشغيل */
export function SpeedRoll({ speed, playing, onChange }: { speed: number; playing: boolean; onChange: (s: number) => void }) {
  const at = SPEEDS.indexOf(speed)
  const pick = (e: React.PointerEvent): void => {
    const r = e.currentTarget.getBoundingClientRect()
    // المقاسات نفسها في styles.css: اللفة 46، والباقي للأرقام
    const n = Math.floor((e.clientX - r.left - 46) / ((r.width - 52) / SPEEDS.length))
    onChange(SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, n))])
  }
  return (
    <div
      className={playing ? 'template speed run' : 'template speed'}
      role="slider"
      tabIndex={0}
      aria-label="سرعة المشاهدة"
      aria-valuemin={SPEEDS[0]}
      aria-valuemax={SPEEDS[SPEEDS.length - 1]}
      aria-valuenow={speed}
      aria-valuetext={`${speed}×`}
      title="السرعة: اسحب الشريط أو اضغط اللفة (X)"
      style={{ '--n': at, '--s': speed } as React.CSSProperties}
      onMouseDown={calm}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        if ((e.target as Element).closest('.roll')) return onChange(nextSpeed(speed))
        e.currentTarget.setPointerCapture(e.pointerId)
        pick(e)
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
      onKeyDown={(e) => {
        const d = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 0
        if (!d) return
        e.preventDefault()
        onChange(SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, at + d))])
      }}
    >
      <span className="template-name" dir="rtl">سرعة المشاهدة</span>
      <i className="template-bed" />
      <i className="speed-way" />
      <i className="speed-tape" />
      {SPEEDS.map((s, i) => (
        <b key={s} className={i === at ? 'now' : i < at ? 'past' : ''} style={{ '--i': i } as React.CSSProperties}>{s}×</b>
      ))}
      <svg className="roll" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
        <path fill="var(--tape)" d="M3 0h6v1h-6zM2 1h8v1h-8zM1 2h2v1h-2zM9 2h2v1h-2zM0 3h2v1h-2zM10 3h2v1h-2zM0 4h2v1h-2zM10 4h2v1h-2zM0 5h2v1h-2zM10 5h2v1h-2zM0 6h2v1h-2zM10 6h2v1h-2zM0 7h2v1h-2zM10 7h2v1h-2zM0 8h2v1h-2zM10 8h2v1h-2zM1 9h2v1h-2zM9 9h2v1h-2zM2 10h8v1h-8zM3 11h6v1h-6z" />
        <path fill="var(--tape-deep)" d="M3 2h6v1h-6zM2 3h2v1h-2zM8 3h2v1h-2zM2 4h1v1h-1zM9 4h1v1h-1zM2 5h1v1h-1zM9 5h1v1h-1zM2 6h1v1h-1zM9 6h1v1h-1zM2 7h1v1h-1zM9 7h1v1h-1zM2 8h2v1h-2zM8 8h2v1h-2zM3 9h6v1h-6z" />
        <path fill="var(--paper)" d="M4 3h4v1h-4zM3 4h6v1h-6zM3 5h6v1h-6zM3 6h6v1h-6zM3 7h6v1h-6zM4 8h4v1h-4z" />
        <path className="spin-a" fill="var(--ink)" d="M5 3h2v1h-2zM5 4h2v1h-2zM5 5h2v1h-2zM5 6h2v1h-2zM5 7h2v1h-2zM5 8h2v1h-2z" />
        <path className="spin-b" fill="var(--ink)" d="M3 5h6v1h-6zM3 6h6v1h-6z" />
      </svg>
    </div>
  )
}

/** قطعة من الشريط بين مقصين: كل نصف يقص عند موضع المشاهدة */
export function CutMarks({ snips, onMark }: { snips: { start: number; end: number }; onMark: (which: 'start' | 'end') => void }) {
  return (
    <div className="template cuts" role="group" aria-label="البداية والنهاية">
      <span className="template-name" dir="rtl">البداية والنهاية</span>
      <i className="template-bed" />
      <span className="cuts-strip">
        <svg width="152" height="16" shapeRendering="crispEdges" aria-hidden="true"><path d="M0 12h4v4h-4zM4 8h4v8h-4zM8 12h4v4h-4zM12 4h4v12h-4zM16 8h4v8h-4zM20 12h4v4h-4zM24 12h4v4h-4zM28 8h4v8h-4zM32 4h4v12h-4zM36 8h4v8h-4zM40 12h4v4h-4zM44 12h4v4h-4zM48 4h4v12h-4zM52 0h4v16h-4zM56 8h4v8h-4zM60 12h4v4h-4zM64 8h4v8h-4zM68 12h4v4h-4zM72 4h4v12h-4zM76 8h4v8h-4zM80 12h4v4h-4zM84 12h4v4h-4zM88 12h4v4h-4zM92 8h4v8h-4zM96 0h4v16h-4zM100 4h4v12h-4zM104 12h4v4h-4zM108 8h4v8h-4zM112 12h4v4h-4zM116 12h4v4h-4zM120 8h4v8h-4zM124 4h4v12h-4zM128 12h4v4h-4zM132 8h4v8h-4zM136 12h4v4h-4zM140 12h4v4h-4zM144 8h4v8h-4zM148 12h4v4h-4z" /></svg>
      </span>
      {(['start', 'end'] as const).map((which) => (
        <button
          key={which}
          className={which}
          onMouseDown={calm}
          onClick={() => onMark(which)}
          title={which === 'start' ? 'البداية هنا (I)' : 'النهاية هنا (O)'}
          aria-label={which === 'start' ? 'البداية هنا' : 'النهاية هنا'}
        >
          <i />
          <svg key={snips[which]} className={snips[which] ? 'snipping' : ''} viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
            <ShearsArt to="down" />
          </svg>
        </button>
      ))}
    </div>
  )
}

export const LASTS = [15, 30, 60]

/** شريط من ثلاث قطع: المختار منها يُقص عن الباقي */
export function LastSeconds({ chosen, onPick }: { chosen: number | null; onPick: (seconds: number) => void }) {
  return (
    <div className="template last" role="group" aria-label="آخر ثوانٍ من المقطع">
      <span className="template-name">آخر ثوانٍ من المقطع</span>
      <i className="template-bed" />
      {LASTS.map((s, i) => (
        <button
          key={s}
          className={chosen === null ? '' : s <= chosen ? 'cut' : 'rest'}
          aria-pressed={s === chosen}
          aria-label={`آخر ${s} ثانية`}
          title={`المشهد هو آخر ${s} ثانية من المقطع (${i + 1})`}
          onMouseDown={calm}
          onClick={() => onPick(s)}
        >
          {s}
        </button>
      ))}
      <i className="last-end" />
    </div>
  )
}
