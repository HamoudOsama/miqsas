import { motion } from 'motion/react'
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { bytes, timecode } from '../../../shared/format'
import { cleanName } from '../../../shared/names'
import type { Clip, MediaInfo, Selection, Settings } from '../../../shared/types'
import { sound } from '../lib/sound'
import * as I from './icons'
import { Timeline } from './Timeline'

const THUMBS = 18
const SPEEDS = [1, 1.5, 2, 4]

export interface Draft {
  name: string
  selection: Selection | null
}

export interface WorkbenchHandle {
  print: HTMLElement | null
  video: HTMLVideoElement | null
  strip: HTMLElement | null
  /** موضع المشهد كنسبة من الشريط الظاهر */
  range(): [number, number]
}

interface Props {
  ref: React.Ref<WorkbenchHandle>
  clip: Clip
  draft: Draft | undefined
  arriveFrom: 'pile' | 'trays'
  settings: Settings
  /** نافذة أو قائمة مفتوحة: الاختصارات لها */
  paused: boolean
  onSettings: (patch: Partial<Settings>) => void
  onDraft: (d: Draft) => void
  onCommit: (name: string, selection: Selection, isCut: boolean) => void
  onDiscard: () => void
  onKeep: () => void
  onLater: () => void
}

interface TrackList {
  length: number
  [i: number]: { enabled: boolean }
}

export function Workbench(p: Props) {
  const { clip, settings } = p
  const video = useRef<HTMLVideoElement>(null)
  const print = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const nameBox = useRef<HTMLInputElement>(null)
  const tag = useRef<HTMLFormElement>(null)

  const [info, setInfo] = useState<MediaInfo | null>(null)
  const [error, setError] = useState('')
  const [src, setSrc] = useState('')
  const [proxy, setProxy] = useState<number | null>(null)
  const [thumbs, setThumbs] = useState<(string | undefined)[]>(() => Array(THUMBS).fill(undefined))
  const [wave, setWave] = useState<number[]>([])
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [track, setTrack] = useState(0)
  const [name, setName] = useState(p.draft?.name ?? '')
  const [picked, setPicked] = useState<Selection | null>(p.draft?.selection ?? null)
  const [keyframe, setKeyframe] = useState<number | null>(null)
  const [snip, setSnip] = useState(0)
  const [ready, setReady] = useState(false)
  const [flash, setFlash] = useState(0)

  const duration = info?.duration ?? 0
  const selection = picked ?? { start: 0, end: duration }
  const touched = picked !== null && (picked.start > 0.05 || picked.end < duration - 0.05)
  const previewing = useRef(false)

  useImperativeHandle(p.ref, () => ({
    print: print.current,
    video: video.current,
    strip: strip.current,
    range: () => {
      const s = strip.current?.getBoundingClientRect()
      const at = (cls: string): number => {
        const h = strip.current?.parentElement?.querySelector(cls)?.getBoundingClientRect()
        return s && h ? (h.left + h.width / 2 - s.left) / s.width : 0
      }
      return [at('.handle.start'), at('.handle.end')]
    }
  }))

  // ——— التحميل ———

  const loadProxy = useCallback(async () => {
    setProxy(0)
    const r = await window.api.proxy(clip.id)
    if (r.ok) {
      setSrc(r.value)
      setProxy(null)
    } else setError(r.error)
  }, [clip.id])

  useEffect(() => {
    let alive = true
    void (async () => {
      const r = await window.api.probe(clip.id)
      if (!alive) return
      if (!r.ok) return setError(r.error)
      setInfo(r.value)
      if (r.value.needsProxy) void loadProxy()
      else setSrc(`media://clip/${clip.id}`)
      window.api.requestThumbs(clip.id, THUMBS)
      const w = await window.api.waveform(clip.id)
      if (alive) setWave(w)
    })()
    const offThumb = window.api.onThumb((t) => {
      if (t.clipId === clip.id) setThumbs((old) => old.map((u, i) => (i === t.index ? t.url : u)))
    })
    const offProxy = window.api.onProxyProgress((x) => {
      if (x.clipId === clip.id) setProxy((old) => (old === null ? null : x.progress))
    })
    const v = video.current
    return () => {
      alive = false
      offThumb()
      offProxy()
      // نحرر الملف فوراً كي لا يعيق نقله
      if (v) {
        v.removeAttribute('src')
        v.load()
      }
    }
  }, [clip.id, loadProxy])

  const onVideoError = (): void => {
    if (!src || src.startsWith('media://proxy')) {
      if (src) setError('تعذر عرض هذا المقطع. قد يكون تالفاً أو ما زال قيد التسجيل.')
      return
    }
    void loadProxy()
  }

  const onLoaded = (): void => {
    const v = video.current!
    if (!v.videoWidth) return onVideoError()
    v.volume = settings.volume
    v.playbackRate = speed
    setReady(true)
    if (p.draft?.selection) v.currentTime = p.draft.selection.start
    else void v.play().catch(() => {})
  }

  useEffect(() => {
    const v = video.current
    if (v) {
      v.volume = settings.volume
      v.muted = settings.muted
    }
  }, [settings.volume, settings.muted, src])

  useEffect(() => {
    if (video.current) video.current.playbackRate = speed
  }, [speed])

  useEffect(() => {
    const list = (video.current as unknown as { audioTracks?: TrackList })?.audioTracks
    if (!list || !ready) return
    for (let i = 0; i < list.length; i++) list[i].enabled = i === track
  }, [track, ready])

  useEffect(() => {
    p.onDraft({ name, selection: picked })
  }, [name, picked])

  useEffect(() => {
    if (settings.cutMode !== 'fast' || !touched) return setKeyframe(null)
    let alive = true
    const t = setTimeout(async () => {
      const k = await window.api.keyframe(clip.id, selection.start)
      if (alive) setKeyframe(k)
    }, 220)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [selection.start, touched, settings.cutMode, clip.id])

  // ——— التحكم ———

  /** أثناء السحب نطلب الموضع التالي بعد وصول السابق، فتبقى الصورة حية دون تراكم */
  const pending = useRef<number | null>(null)
  const seek = useCallback((t: number) => {
    const v = video.current
    if (!v || !Number.isFinite(v.duration)) return
    const to = Math.min(v.duration - 0.01, Math.max(0, t))
    previewing.current = false
    if (v.seeking) pending.current = to
    else v.currentTime = to
  }, [])
  const onSeeked = (): void => {
    if (pending.current === null) return
    video.current!.currentTime = pending.current
    pending.current = null
  }
  const time = useCallback(() => pending.current ?? video.current?.currentTime ?? 0, [])

  const toggle = (): void => {
    const v = video.current
    if (!v?.src) return
    previewing.current = false
    setFlash((n) => n + 1)
    if (v.paused) {
      if (v.ended || v.currentTime >= v.duration - 0.05) v.currentTime = selection.start
      void v.play()
    } else v.pause()
  }

  const preview = (): void => {
    const v = video.current
    if (!v?.src) return
    v.currentTime = selection.start
    previewing.current = true
    void v.play()
  }

  const onTime = (): void => {
    const v = video.current!
    if (previewing.current && v.currentTime >= selection.end - 0.03) {
      v.pause()
      previewing.current = false
    }
  }

  const mark = (which: 'start' | 'end'): void => {
    if (!info) return
    const t = time()
    sound.tick()
    if (which === 'start') setPicked({ start: t, end: selection.end > t + 0.5 ? selection.end : duration })
    else setPicked({ start: selection.start < t - 0.5 ? selection.start : 0, end: Math.max(0.5, t) })
  }

  /** من نهاية المقطع دائماً، أينما كان موضع المشاهدة */
  const last = (seconds: number): void => {
    if (!info) return
    const start = Math.max(0, duration - seconds)
    sound.tick()
    setPicked({ start, end: duration })
    video.current?.pause()
    seek(start)
  }

  const reject = (): void => {
    nameBox.current?.focus()
    tag.current?.animate(
      [0, -9, 8, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 320, easing: 'ease-out' }
    )
  }

  const commit = (): void => {
    if (!info) return
    if (!cleanName(name)) return reject()
    setSnip((n) => n + 1)
    p.onCommit(cleanName(name), selection, touched)
  }

  const step = (s: number): void => {
    video.current?.pause()
    seek(time() + s)
  }

  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    if (p.paused || e.defaultPrevented) return
    const el = e.target as HTMLElement
    const typing = el instanceof HTMLInputElement && el.type !== 'range'
    if (typing) {
      if (e.key === 'Escape') el.blur()
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    // e.code يتبع موضع الزر لا الحرف، فتعمل الاختصارات والكيبورد عربي
    const frame = 1 / (info?.fps || 30)
    const map: Record<string, () => void> = {
      Space: toggle,
      KeyK: () => p.onKeep(),
      KeyI: () => mark('start'),
      KeyO: () => mark('end'),
      KeyP: preview,
      KeyM: () => p.onSettings({ muted: !settings.muted }),
      KeyS: () => p.onLater(),
      KeyX: () => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]),
      ArrowRight: () => seek(time() + (e.shiftKey ? 1 : 5)),
      ArrowLeft: () => seek(time() - (e.shiftKey ? 1 : 5)),
      Period: () => step(frame),
      Comma: () => step(-frame),
      Home: () => seek(0),
      Digit1: () => last(15),
      Digit2: () => last(30),
      Digit3: () => last(60),
      Delete: () => p.onDiscard(),
      Enter: () => nameBox.current?.focus()
    }
    const run = map[e.code] ?? (e.key === 'Enter' ? map.Enter : undefined)
    if (!run) return
    // الزر المركّز عليه يستجيب لمفتاحيه بنفسه
    if (el instanceof HTMLButtonElement && (e.code === 'Space' || e.key === 'Enter')) return
    if (e.repeat && ['KeyK', 'KeyS', 'Delete', 'Enter'].includes(e.code)) return
    e.preventDefault()
    run()
  }
  useEffect(() => {
    const fn = (e: KeyboardEvent): void => keys.current(e)
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [])

  useEffect(() => {
    if (p.paused) video.current?.pause()
  }, [p.paused])

  const size = bytes(clip.size)
  const estimate = touched && duration ? bytes((clip.size * (selection.end - (keyframe ?? selection.start))) / duration) : null
  const fromX = p.arriveFrom === 'pile' ? '46vw' : '-46vw'

  return (
    <>
      <div className="stage">
        <motion.div
          ref={print}
          className="print"
          style={{ '--ar': info ? info.width / info.height : 16 / 9 } as React.CSSProperties}
          initial={{ x: fromX, scale: 0.22, rotate: p.arriveFrom === 'pile' ? 9 : -14, opacity: 0.6 }}
          animate={{ x: 0, scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 210, damping: 24, mass: 0.9 }}
        >
          <Tape side="right" />
          <Tape side="left" />
          <div className="frame" onClick={toggle}>
            <video
              ref={video}
              src={src || undefined}
              onLoadedMetadata={onLoaded}
              onError={onVideoError}
              onSeeked={onSeeked}
              onTimeUpdate={onTime}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              playsInline
            />
            {error ? (
              <div className="veil">
                <I.Warning width={52} height={52} />
                <p>{error}</p>
                <p className="hint">اضغط S لتأجيله أو Delete لاستبعاده.</p>
              </div>
            ) : proxy !== null ? (
              <div className="veil">
                <p>نجهّز نسخة للمعاينة، فترميز هذا المقطع لا يُعرض مباشرة</p>
                <div className="paper-bar"><i style={{ transform: `scaleX(${proxy})` }} /></div>
              </div>
            ) : (
              flash > 0 && (
                <motion.span key={flash} className="flash" initial={{ scale: 0.7, opacity: 0.95 }} animate={{ scale: 1.25, opacity: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
                  {playing ? <I.Play width={44} height={44} /> : <I.Pause width={44} height={44} />}
                </motion.span>
              )
            )}
          </div>
          <div className="caption">
            {clip.folder && <b>{clip.folder}</b>}
            <bdi title={clip.title + clip.ext}>{clip.title}</bdi>
            <span>{size.value} {size.unit}</span>
          </div>
        </motion.div>
      </div>

      <div className="transport">
        <div className="group" dir="ltr">
          <button className="ghost" onClick={() => seek(time() - 5)} title="رجوع 5 ثوانٍ (←)" aria-label="رجوع 5 ثوانٍ"><I.Backward /></button>
          <button className="play" onClick={toggle} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'} title="تشغيل وإيقاف (مسافة)">
            {playing ? <I.Pause width={26} height={26} /> : <I.Play width={26} height={26} />}
          </button>
          <button className="ghost" onClick={() => seek(time() + 5)} title="تقدم 5 ثوانٍ (→)" aria-label="تقدم 5 ثوانٍ"><I.Forward /></button>
          <button
            className="ghost text"
            onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
            title="سرعة المشاهدة (X)"
            aria-label={`سرعة المشاهدة ${speed}`}
          >
            {speed}×
          </button>
        </div>

        <div className="group marks">
          <button className="chip" onClick={() => mark('start')} title="البداية هنا (I)"><I.MarkIn />البداية<span className="wide">هنا</span></button>
          <button className="chip" onClick={() => mark('end')} title="النهاية هنا (O)"><I.MarkOut />النهاية<span className="wide">هنا</span></button>
          <span className="chips" role="group" aria-label="حدد آخر ثوانٍ من المقطع">
            <span>آخر</span>
            {[15, 30, 60].map((s, i) => (
              <button key={s} onMouseDown={(e) => e.preventDefault() /* لا تأخذ التركيز، فتبقى المسافة للتشغيل وEnter للتسمية */} onClick={() => last(s)} title={`المشهد هو آخر ${s} ثانية من المقطع (${i + 1})`}>{s} ث</button>
            ))}
          </span>
          <button className="ghost" onClick={preview} disabled={!touched} title="شاهد المشهد المحدد (P)" aria-label="شاهد المشهد المحدد"><I.Preview /></button>
        </div>

        <div className="group">
          {info && info.audio.length > 1 && (
            <label className="select" title="المسار المسموع أثناء المعاينة. كل المسارات تبقى في المقطع الناتج.">
              <I.Tracks />
              <select value={track} onChange={(e) => setTrack(Number(e.target.value))} aria-label="مسار الصوت المسموع">
                {info.audio.map((a) => (
                  <option key={a.index} value={a.index}>{a.title || `صوت ${a.index + 1}`}</option>
                ))}
              </select>
            </label>
          )}
          <button className="ghost" onClick={() => p.onSettings({ muted: !settings.muted })} title="كتم الصوت (M)" aria-label="كتم الصوت" aria-pressed={settings.muted}>
            {settings.muted ? <I.Muted /> : <I.Volume />}
          </button>
          <input
            className="volume"
            type="range"
            dir="ltr"
            min={0}
            max={1}
            step={0.02}
            value={settings.muted ? 0 : settings.volume}
            style={{ '--v': settings.muted ? 0 : settings.volume } as React.CSSProperties}
            onChange={(e) => p.onSettings({ volume: Number(e.target.value), muted: false })}
            aria-label="مستوى الصوت"
          />
        </div>
      </div>

      {duration > 0 ? (
        <Timeline
          duration={duration}
          selection={selection}
          touched={touched}
          keyframe={keyframe}
          thumbs={thumbs}
          wave={wave}
          time={time}
          onSeek={seek}
          onSelect={setPicked}
          stripRef={strip}
          snip={snip}
        />
      ) : (
        <div className="timeline blank" />
      )}

      <div className="actions">
        <form
          ref={tag}
          className="tag"
          onSubmit={(e) => {
            e.preventDefault()
            commit()
          }}
        >
          <span className="hole" />
          <input
            ref={nameBox}
            id="clip-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ماذا حدث في المشهد؟"
            aria-label="اسم المقطع"
            maxLength={140}
            autoComplete="off"
            spellCheck={false}
          />
          {estimate && (
            <span className="estimate"><b dir="ltr">{timecode(selection.end - selection.start)}</b><small>نحو {estimate.value} {estimate.unit}</small></span>
          )}
          <button className="primary" type="submit" disabled={!info} title={touched ? 'قص المشهد واحفظه بهذا الاسم (Enter)' : 'لم تحدد مشهداً، فسيُحفظ المقطع كاملاً بالاسم الجديد (Enter)'}>
            <I.Scissors width={28} height={28} />
            <span>{touched ? 'قصها' : 'سمّها'}</span>
          </button>
        </form>
        <div className="group">
          <button className="chip" onClick={p.onLater} title="انقله إلى آخر القائمة (S)"><I.Later />لاحقاً</button>
          <button className="chip" onClick={p.onKeep} title="لا قص ولا تغيير اسم، ولن يظهر مجدداً (K)"><I.Keep />أبقه كما هو</button>
          <button className="chip danger" onClick={p.onDiscard} title="انقله إلى سلة المحذوفات (Delete)"><I.Bin />استبعده</button>
        </div>
      </div>
    </>
  )
}

function Tape({ side }: { side: 'right' | 'left' }) {
  return (
    <motion.i
      className={`tape ${side}`}
      initial={{ opacity: 0, scale: 1.7 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: side === 'right' ? 0.34 : 0.42, duration: 0.16, ease: 'easeOut' }}
    />
  )
}
