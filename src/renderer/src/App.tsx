import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { clipCount } from '../../shared/format'
import { TRASH_FOLDER } from '../../shared/names'
import type { AppState, Clip, JobUpdate, Selection, Settings, SortOrder } from '../../shared/types'
import { bump, sendPrint, snipStrip } from './lib/fx'
import { setSounds, sound } from './lib/sound'
import * as I from './ui/icons'
import { History, Queue, SettingsPanel, Shortcuts } from './ui/Panels'
import { Finish, Welcome } from './ui/Screens'
import { BasketTray, FolderTray, Pile, Saved, TrashButton, UndoButton } from './ui/Trays'
import { PlainWordmark } from './ui/Wordmark'
import icon from './assets/icon.svg'
import { Workbench, type Draft, type WorkbenchHandle } from './ui/Workbench'

type Panel = 'queue' | 'saved' | 'out' | 'settings' | 'keys' | null

interface Toast {
  id: number
  tone: 'ok' | 'bad'
  text: string
  undo?: boolean
}

export interface Session {
  cut: number
  kept: number
  discarded: number
  savedBytes: number
  toFolder: number
}
const EMPTY: Session = { cut: 0, kept: 0, discarded: 0, savedBytes: 0, toFolder: 0 }

function sorted(clips: Clip[], order: SortOrder): Clip[] {
  const by = {
    newest: (a: Clip, b: Clip) => b.mtimeMs - a.mtimeMs,
    oldest: (a: Clip, b: Clip) => a.mtimeMs - b.mtimeMs,
    largest: (a: Clip, b: Clip) => b.size - a.size
  }[order]
  return [...clips].sort((a, b) => by(a, b) || a.title.localeCompare(b.title))
}

export function App() {
  const [app, setApp] = useState<AppState | null>(null)
  const [folder, setFolder] = useState<{ root: string; name: string; reviewed: number } | null>(null)
  const [queue, setQueue] = useState<Clip[]>([])
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [visit, setVisit] = useState(0)
  const [arriveFrom, setArriveFrom] = useState<'pile' | 'trays'>('pile')
  const [panel, setPanel] = useState<Panel>(null)
  const [busy, setBusy] = useState(false)
  const [undoing, setUndoing] = useState(false)
  const [jobs, setJobs] = useState<Record<string, JobUpdate>>({})
  const [session, setSession] = useState<Session>(EMPTY)
  const [toast, setToast] = useState<Toast | null>(null)
  const [dropping, setDropping] = useState(false)

  const bench = useRef<WorkbenchHandle>(null)
  const folderArt = useRef<SVGSVGElement>(null)
  const basketArt = useRef<SVGSVGElement>(null)
  const drafts = useRef(new Map<string, Draft>())
  const inFlight = useRef(new Map<string, Clip>())
  const toastId = useRef(0)
  const since = useRef(0)

  const current = queue.find((c) => c.id === currentId) ?? null
  const running = Object.values(jobs)
  const settings = app?.settings

  const say = useCallback((tone: Toast['tone'], text: string, undo = false) => {
    setToast({ id: ++toastId.current, tone, text, undo })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), toast.tone === 'bad' ? 12_000 : 5_000)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    void window.api.state().then((s) => {
      setSounds(s.settings.sounds)
      setApp(s)
      if (s.recovered) say('ok', 'أُغلق التطبيق في منتصف عملية سابقة، فأكملناها أو ألغيناها، ولم يضع أي ملف.')
    })
  }, [say])

  const patchSettings = useCallback((patch: Partial<Settings>) => {
    if (patch.sounds !== undefined) setSounds(patch.sounds)
    setApp((a) => a && { ...a, settings: { ...a.settings, ...patch } })
    void window.api.saveSettings(patch)
  }, [])

  const go = useCallback((id: string | null, from: 'pile' | 'trays' = 'pile') => {
    setArriveFrom(from)
    setCurrentId(id)
    setVisit((v) => v + 1)
  }, [])

  // ——— المجلد ———

  const open = useCallback(
    async (path: string, fresh = true) => {
      setBusy(true)
      const r = await window.api.openFolder(path)
      setBusy(false)
      if (!r.ok) return say('bad', r.error)
      const list = sorted(r.value.clips, app?.settings.sort ?? 'newest')
      setFolder({ root: r.value.root, name: r.value.rootName, reviewed: r.value.reviewed })
      setQueue(list)
      if (fresh) {
        setSession(EMPTY)
        since.current = Date.now()
      }
      setApp((a) => a && { ...a, lastRoot: r.value.root })
      go(list[0]?.id ?? null)
      setPanel(null)
    },
    [app?.settings.sort, go, say]
  )

  // في صفحة النهاية: ما سُجّل أثناء الغياب يظهر عند العودة إلى النافذة
  const idle = !!folder && !currentId && !queue.length && !running.length && !busy && !undoing
  useEffect(() => {
    if (!idle || !folder) return
    let looking = false
    const look = async (): Promise<void> => {
      if (looking) return
      looking = true
      const r = await window.api.openFolder(folder.root)
      looking = false
      if (r.ok && r.value.clips.length) {
        const list = sorted(r.value.clips, settings?.sort ?? 'newest')
        setQueue(list)
        go(list[0].id)
      }
    }
    const onFocus = (): void => void look()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [idle, folder, settings?.sort, go])

  const openTrash = (): void => (session.toFolder > 0 ? window.api.reveal() : window.api.openBin())

  const choose = useCallback(async () => {
    const path = await window.api.chooseFolder()
    if (path) await open(path)
  }, [open])

  useEffect(() => {
    let depth = 0
    const over = (e: DragEvent): void => e.preventDefault()
    const enter = (): void => {
      depth++
      setDropping(true)
    }
    const leave = (): void => {
      if (--depth <= 0) setDropping(false)
    }
    const drop = (e: DragEvent): void => {
      e.preventDefault()
      depth = 0
      setDropping(false)
      const file = e.dataTransfer?.files[0]
      if (file) void open(window.api.pathForFile(file))
    }
    const events = { dragover: over, dragenter: enter, dragleave: leave, drop }
    for (const [k, fn] of Object.entries(events)) window.addEventListener(k, fn as EventListener)
    return () => {
      for (const [k, fn] of Object.entries(events)) window.removeEventListener(k, fn as EventListener)
    }
  }, [open])

  // ——— الأعمال الجارية في الخلفية ———

  useEffect(
    () =>
      window.api.onJob((job) => {
        if (job.status === 'queued' || job.status === 'running') {
          setJobs((j) => ({ ...j, [job.id]: job }))
          return
        }
        setJobs(({ [job.id]: _done, ...rest }) => rest)
        const clip = inFlight.current.get(job.clipId)
        inFlight.current.delete(job.clipId)

        if (job.status === 'failed') {
          // يعود المقطع إلى أول القائمة ومعه الاسم والمشهد كما كانا
          if (clip) {
            setQueue((q) => (q.some((c) => c.id === clip.id) ? q : [clip, ...q]))
            setCurrentId((id) => id ?? clip.id)
          }
          say('bad', `«${job.title}» عاد إلى القائمة. ${job.error ?? ''}`)
          return
        }
        drafts.current.delete(job.clipId)
        setApp((a) => a && { ...a, totals: job.totals ?? a.totals, undoLabel: job.undoLabel ?? null })
        const where = job.disposal === 'folder' ? `مجلد «${TRASH_FOLDER}»` : 'سلة المحذوفات'
        if (job.kind === 'discard') say('ok', `استُبعد «${job.title}» إلى ${where}`, true)
        else if (job.kind === 'cut') say('ok', `حُفظ «${job.finalName}»${job.disposal === 'folder' ? `، والأصل في ${where}` : ''}`, true)
        else if (job.kind === 'rename') say('ok', `حُفظ كاملاً باسم «${job.finalName}»`, true)
        else say('ok', `بقي «${job.title}» كما هو`, true)

        setSession((s) => ({
          cut: s.cut + (job.kind === 'cut' ? 1 : 0),
          kept: s.kept + (job.kind === 'rename' || job.kind === 'keep' ? 1 : 0),
          discarded: s.discarded + (job.kind === 'discard' ? 1 : 0),
          savedBytes: s.savedBytes,
          toFolder: s.toFolder + (job.disposal === 'folder' ? 1 : 0)
        }))
      }),
    [say]
  )

  // التوفير في هذه الجلسة هو فرق المجموع الكلي منذ فتح المجلد
  const base = useRef(0)
  useEffect(() => {
    if (app) base.current = app.totals.savedBytes
  }, [folder?.root])
  const sessionSaved = Math.max(0, (app?.totals.savedBytes ?? 0) - base.current)

  // ——— القرارات ———

  /** يخرج المقطع الحالي من القائمة ويظهر التالي فوراً، والعمل على الملف يكتمل في الخلفية */
  const advance = useCallback(
    (clip: Clip, requeue = false) => {
      const i = queue.findIndex((c) => c.id === clip.id)
      const rest = queue.filter((c) => c.id !== clip.id)
      const next = rest[i] ?? rest[0] ?? null
      setQueue(requeue ? [...rest, clip] : rest)
      go(next?.id ?? (requeue ? clip.id : null))
      const after = rest[(next ? rest.indexOf(next) : 0) + 1]
      if (after) setTimeout(() => window.api.prefetch(after.id), 1500)
    },
    [queue, go]
  )

  const commit = (name: string, selection: Selection, isCut: boolean): void => {
    const h = bench.current
    if (!current || !h || !settings) return
    drafts.current.set(current.id, { name, selection: isCut ? selection : null })
    inFlight.current.set(current.id, current)
    if (isCut && h.strip) {
      sound.snip()
      const [a, b] = h.range()
      snipStrip(h.strip, a, b, name, folderArt.current)
      if (h.print) sendPrint(h.print, h.video, folderArt.current, 'pile')
    } else if (h.print) {
      sound.slide()
      sendPrint(h.print, h.video, folderArt.current, 'folder')
    }
    void window.api.commit({ clipId: current.id, name, selection, mode: settings.cutMode }).catch(() => lost(current))
    advance(current)
  }

  const lost = (clip: Clip): void => {
    inFlight.current.delete(clip.id)
    say('bad', `لم نجد «${clip.title}» في المجلد. حدّث القائمة لمعرفة الموجود الآن.`)
  }

  const discard = (): void => {
    const h = bench.current
    if (!current || !h) return
    inFlight.current.set(current.id, current)
    sound.tear()
    if (h.print) sendPrint(h.print, h.video, basketArt.current, 'tear')
    void window.api.discard(current.id).catch(() => lost(current))
    advance(current)
  }

  const keep = (): void => {
    const h = bench.current
    if (!current || !h) return
    inFlight.current.set(current.id, current)
    sound.slide()
    if (h.print) sendPrint(h.print, h.video, folderArt.current, 'folder')
    void window.api.keep(current.id).catch(() => lost(current))
    advance(current)
  }

  const later = (): void => {
    if (!current) return
    if (queue.length < 2) return say('ok', 'هذا آخر مقطع في القائمة.')
    sound.slide()
    const pile = document.querySelector('.pile-art')
    if (bench.current?.print) sendPrint(bench.current.print, bench.current.video, pile, 'pile')
    advance(current, true)
  }

  /** دون معرّف: آخر قرار. ومعه: استرجاع مقطع بعينه من قائمة المستبعدة */
  const undo = useCallback(async (opId?: string) => {
    if (undoing) return
    setUndoing(true)
    const r = await window.api.undo(opId)
    setUndoing(false)
    if (!r.ok) {
      const s = await window.api.state()
      setApp(s)
      return say('bad', r.error)
    }
    const { clip, kind, at, name, selection, totals, undoLabel, root } = r.value
    setApp((a) => a && { ...a, totals, undoLabel })
    // قرار من جلسة سابقة ليس في عدّادات هذه الجلسة
    if (at >= since.current) setSession((s) => ({
      ...s,
      cut: Math.max(0, s.cut - (kind === 'cut' ? 1 : 0)),
      kept: Math.max(0, s.kept - (kind === 'rename' || kind === 'keep' ? 1 : 0)),
      discarded: Math.max(0, s.discarded - (kind === 'discard' ? 1 : 0))
    }))
    drafts.current.set(clip.id, { name, selection })
    sound.slide()
    bump(kind === 'discard' ? basketArt.current : folderArt.current)
    say('ok', `عاد «${clip.title}» كما كان`)
    if (folder && root !== folder.root) return open(root)
    if (!folder) return open(root)
    setQueue((q) => [clip, ...q.filter((c) => c.id !== clip.id)])
    go(clip.id, 'trays')
  }, [undoing, folder, open, go, say])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.value !== ''
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey && !typing) {
        e.preventDefault()
        if (app?.undoLabel) void undo()
      } else if (e.key === 'Escape' && panel) {
        e.preventDefault()
        setPanel(null)
      } else if (!(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.altKey && !e.metaKey && folder) {
        if (e.code === 'KeyQ') setPanel((p) => (p === 'queue' ? null : 'queue'))
        if (e.code === 'F1' || (e.code === 'Slash' && e.shiftKey)) setPanel((p) => (p === 'keys' ? null : 'keys'))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [app?.undoLabel, undo, panel, folder])

  const resort = (sort: SortOrder): void => {
    patchSettings({ sort })
    setQueue((q) => sorted(q, sort))
  }

  const working = useMemo(() => running.find((j) => j.status === 'running') ?? running[0], [running])
  if (!app || !settings) return null
  const counts = { saved: session.cut + session.kept, out: session.discarded }

  return (
    <div className="app">
      <header className="titlebar">
        {folder && (
          <>
            <span className="logo"><img src={icon} alt="" /><PlainWordmark /></span>
            <button className="folder-name" onClick={() => setPanel('queue')} title={folder.root}>
              <I.Folder width={18} height={18} />
              <bdi>{folder.name}</bdi>
            </button>
          </>
        )}
        <span className="spacer" />
        <AnimatePresence>
          {working && (
            <motion.div className="job" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} role="status">
              <I.Scissors width={18} height={18} className="chopping" />
              <span>{working.kind === 'discard' ? 'ننقل' : 'نحفظ'} «{working.title}»{running.length > 1 ? ` وبعده ${running.length - 1}` : ''}</span>
              <i style={{ transform: `scaleX(${Math.max(0.04, working.progress)})` }} />
            </motion.div>
          )}
        </AnimatePresence>
        {folder && (
          <>
            <Saved value={app.totals.savedBytes} />
            <nav>
              <button className="chip" onClick={() => setPanel('keys')} title="اختصارات لوحة المفاتيح (F1)" aria-label="اختصارات لوحة المفاتيح"><I.Keys /></button>
              <button className="chip settings" onClick={() => setPanel('settings')} title="الإعدادات" aria-label="الإعدادات"><I.Sliders /></button>
            </nav>
          </>
        )}
      </header>

      {!folder ? (
        <Welcome lastRoot={app.lastRoot} busy={busy} onChoose={() => void choose()} onContinue={() => app.lastRoot && void open(app.lastRoot)} />
      ) : (
        <main className="desk">
          <aside className="side">
            <Pile left={Math.max(0, queue.length - (current ? 1 : 0))} onOpen={() => setPanel('queue')} />
            <TrashButton toFolder={session.toFolder > 0} onOpen={openTrash} />
          </aside>
          {current ? (
            <Workbench
              key={`${current.id}-${visit}`}
              ref={bench}
              clip={current}
              draft={drafts.current.get(current.id)}
              arriveFrom={arriveFrom}
              settings={settings}
              paused={panel !== null}
              onSettings={patchSettings}
              onDraft={(d) => void drafts.current.set(current.id, d)}
              onCommit={commit}
              onDiscard={discard}
              onKeep={keep}
              onLater={later}
            />
          ) : (
            <Finish
              session={{ ...session, savedBytes: sessionSaved }}
              reviewedBefore={folder.reviewed}
              pending={running.length}
              onChoose={() => void choose()}
              onOpenTrash={openTrash}
            />
          )}
          <aside className="side end">
            <FolderTray ref={folderArt} count={counts.saved} onOpen={() => setPanel('saved')} />
            <BasketTray ref={basketArt} count={counts.out} onOpen={() => setPanel('out')} />
            <UndoButton label={app.undoLabel} busy={undoing} onUndo={() => void undo()} />
          </aside>
        </main>
      )}

      <AnimatePresence>
        {panel === 'queue' && folder && (
          <Queue
            key="queue"
            clips={queue}
            currentId={currentId}
            root={folder}
            sort={settings.sort}
            busy={busy}
            onSort={resort}
            onPick={(id) => {
              setPanel(null)
              if (id !== currentId) go(id)
            }}
            onChoose={() => void choose()}
            onRefresh={() => void open(folder.root, false)}
            onClose={() => setPanel(null)}
          />
        )}
        {(panel === 'saved' || panel === 'out') && (
          <History
            key={panel}
            kind={panel}
            since={since.current}
            version={counts.saved + counts.out}
            busy={undoing}
            onRestore={(id) => {
              setPanel(null)
              void undo(id)
            }}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === 'settings' && <SettingsPanel key="settings" settings={settings} version={app.version} onChange={patchSettings} onClose={() => setPanel(null)} />}
        {panel === 'keys' && <Shortcuts key="keys" onClose={() => setPanel(null)} />}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className={`toast ${toast.tone}`}
            role={toast.tone === 'bad' ? 'alert' : 'status'}
            initial={{ opacity: 0, y: 26, rotate: -2 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          >
            {toast.tone === 'bad' && <I.Warning width={20} height={20} />}
            <span>{toast.text}</span>
            {toast.undo && app.undoLabel && <button onClick={() => void undo()}>تراجع</button>}
            {toast.tone === 'bad' && <button onClick={() => setToast(null)} aria-label="إخفاء الرسالة"><I.Close width={16} height={16} /></button>}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {dropping && (
          <motion.div className="drop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <p>أفلت المجلد هنا</p>
          </motion.div>
        )}
      </AnimatePresence>
      <span className="sr" role="status">{current ? `المقطع الحالي ${current.title}، والباقي ${clipCount(queue.length - 1)}` : ''}</span>
    </div>
  )
}
