import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { byAbout, timecode } from '../../../shared/format'
import type { Selection } from '../../../shared/types'

const MIN = 0.5

interface Props {
  duration: number
  selection: Selection
  touched: boolean
  /** البداية الفعلية في القص السريع */
  keyframe: number | null
  thumbs: (string | undefined)[]
  wave: number[]
  time: () => number
  onSeek: (t: number) => void
  onSelect: (s: Selection) => void
  stripRef: React.RefObject<HTMLDivElement | null>
  /** يتغير مع كل قصة ليُغلق المقصان */
  snip: number
}

type Drag = 'seek' | 'start' | 'end'

export function Timeline(p: Props) {
  const { duration, selection, keyframe, stripRef, onSeek, onSelect } = p
  const [view, setView] = useState<[number, number]>([0, duration])
  const [drag, setDrag] = useState<Drag | null>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const flag = useRef<HTMLSpanElement>(null)
  const live = useRef({ view, selection, drag })
  live.current = { view, selection, drag }

  const span = view[1] - view[0]
  const pct = useCallback((t: number) => ((t - view[0]) / span) * 100, [view, span])

  useEffect(() => {
    let frame = 0
    const loop = (): void => {
      const t = p.time()
      const [a, b] = live.current.view
      const x = ((t - a) / (b - a)) * 100
      if (playhead.current) {
        playhead.current.style.left = `${x}%`
        playhead.current.style.visibility = x < -0.1 || x > 100.1 ? 'hidden' : 'visible'
      }
      if (flag.current) {
        const text = timecode(t, true)
        if (flag.current.textContent !== text) flag.current.textContent = text
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [p.time])

  const timeAt = (clientX: number): number => {
    const r = stripRef.current!.getBoundingClientRect()
    const [a, b] = live.current.view
    return Math.min(duration, Math.max(0, a + ((clientX - r.left) / r.width) * (b - a)))
  }

  const apply = (mode: Drag, t: number): void => {
    const s = live.current.selection
    if (mode === 'seek') return onSeek(t)
    const next =
      mode === 'start'
        ? { start: Math.min(t, s.end - MIN), end: s.end }
        : { start: s.start, end: Math.max(t, s.start + MIN) }
    onSelect(next)
    onSeek(mode === 'start' ? next.start : next.end)
  }

  const begin = (mode: Drag) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag(mode)
    if (mode === 'seek') apply(mode, timeAt(e.clientX))
  }
  const move = (e: React.PointerEvent): void => {
    if (live.current.drag) apply(live.current.drag, timeAt(e.clientX))
  }
  const stop = (): void => setDrag(null)

  // العجلة تكبّر حول المؤشر، ومع Shift تتحرك يميناً ويساراً
  useEffect(() => {
    const el = stripRef.current
    if (!el) return
    const wheel = (e: WheelEvent): void => {
      e.preventDefault()
      const [a, b] = live.current.view
      const len = b - a
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const d = ((e.deltaX || e.deltaY) / 800) * len
        const from = Math.min(duration - len, Math.max(0, a + d))
        setView([from, from + len])
        return
      }
      const at = timeAt(e.clientX)
      const size = Math.min(duration, Math.max(Math.min(10, duration), len * Math.exp(e.deltaY * 0.0014)))
      const from = Math.min(duration - size, Math.max(0, at - ((at - a) / len) * size))
      setView([from, from + size])
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [duration])

  const ticks = useMemo(() => {
    const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find((s) => span / s <= 13) ?? 3600
    const minor = step / 5
    const out: { t: number; major: boolean }[] = []
    for (let i = Math.ceil(view[0] / minor); i * minor <= view[1] + 1e-6; i++) out.push({ t: i * minor, major: i % 5 === 0 })
    return out
  }, [view, span])

  const wavePath = useMemo(() => {
    const n = p.wave.length
    if (!n) return ''
    let d = ''
    p.wave.forEach((v, i) => {
      const h = 1.5 + v * 26
      d += `M${i * 3} ${30 - h}h2v${h}h-2z`
    })
    return d
  }, [p.wave])

  const nudge = (which: 'start' | 'end') => (e: React.KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    e.stopPropagation()
    const s = live.current.selection
    apply(which, Math.min(duration, Math.max(0, s[which] + dir * (e.shiftKey ? 1 : 0.1))))
  }

  const scene = selection.end - selection.start
  // المقص يقف فوق المسطرة، فنخفي الرقم الذي تحته
  const hidden = (t: number): boolean => [selection.start, selection.end].some((x) => Math.abs(pct(t) - pct(x)) < 2.4)
  const early = keyframe !== null && selection.start - keyframe > 0.15 ? keyframe : null
  const zoomed = span < duration - 0.01

  return (
    <div className="timeline" dir="ltr" onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}>
      <div className="ruler" onPointerDown={begin('seek')}>
        {ticks.map(({ t, major }) => (
          <i key={t} className={major ? 'tick major' : 'tick'} style={{ left: `${pct(t)}%` }}>
            {major && !hidden(t) && <span>{timecode(t)}</span>}
          </i>
        ))}
      </div>

      <div className="strip-wrap">
        <div className="strip" ref={stripRef} onPointerDown={begin('seek')}>
          <div className="film" style={{ left: `${pct(0)}%`, width: `${(duration / span) * 100}%` }}>
            <div className="thumbs">
              {p.thumbs.map((url, i) => (
                <span key={i} className={url ? 'in' : ''}>{url && <img src={url} alt="" draggable={false} />}</span>
              ))}
            </div>
            <svg className="wave" viewBox={`0 0 ${Math.max(1, p.wave.length * 3)} 30`} preserveAspectRatio="none">
              <path d={wavePath} />
            </svg>
          </div>
          <div className="off" style={{ left: 0, width: `${Math.max(0, pct(selection.start))}%` }} />
          <div className="off" style={{ left: `${Math.min(100, pct(selection.end))}%`, right: 0 }} />
          {early !== null && (
            <div
              className="early"
              style={{ left: `${pct(early)}%`, width: `${pct(selection.start) - pct(early)}%` }}
              title="القص السريع يبدأ من هنا"
            />
          )}
        </div>

        {(['start', 'end'] as const).map((which) => {
          const x = pct(selection[which])
          return (
            <div
              key={which}
              className={`handle ${which}${drag === which ? ' dragging' : ''}`}
              style={{ left: `${x}%`, visibility: x < -0.1 || x > 100.1 ? 'hidden' : 'visible' }}
              role="slider"
              tabIndex={0}
              aria-label={which === 'start' ? 'بداية المشهد' : 'نهاية المشهد'}
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(selection[which])}
              aria-valuetext={timecode(selection[which], true)}
              onPointerDown={begin(which)}
              onKeyDown={nudge(which)}
            >
              <span className="cutline" />
              <svg key={p.snip} viewBox="-18 -44 36 54" className={p.snip ? 'shears snipping' : 'shears'}>
                <g className="blade a">
                  <path d="M-2.500 -27h5l1.400 11L.5 5-3 -16z" />
                  <circle cx="0" cy="-33" r="5.800" />
                </g>
                <g className="blade b2">
                  <path d="M-2.500 -27h5L3 -16-.5 5-3.900 -16z" />
                  <circle cx="0" cy="-33" r="5.800" />
                </g>
                <circle className="pin" cx="0" cy="-16" r="1.700" />
              </svg>
              {drag === which && <span className="bubble">{timecode(selection[which], true)}</span>}
            </div>
          )
        })}

        <div className="playhead" ref={playhead}><span ref={flag} /></div>
      </div>

      <div className="under">
        {p.touched && (
          <span className="scene" style={{ left: `${Math.min(94, Math.max(6, pct((selection.start + selection.end) / 2)))}%` }} dir="rtl">
            المشهد {timecode(scene)}
            {early !== null && <em>، ويبدأ قبله {byAbout(selection.start - early)}</em>}
          </span>
        )}
        {zoomed && (
          <button className="zoom-reset" dir="rtl" onClick={() => setView([0, duration])}>اعرض المقطع كاملاً</button>
        )}
      </div>
    </div>
  )
}
