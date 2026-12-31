import { app, BrowserWindow, dialog, ipcMain, nativeTheme, protocol, screen, session, shell,
  type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type {
  Clip, CommitRequest, JobUpdate, MediaInfo, OpenedFolder, OpKind, Result, Settings, UndoResult
} from '../shared/types'
import { Disposer } from './core/disposer'
import { describeError, UserError } from './core/errors'
import { releaseFile, setFfmpegDir } from './core/ffmpeg'
import { buildProxy, keyframeBefore, probe, thumbnails, waveform } from './core/media'
import { Operations } from './core/operations'
import { scan, toClip, type ScannedClip } from './core/scanner'
import { adoptState, Store, type OpRecord } from './core/store'
import { serveFile } from './media-protocol'

const MAT = '#002626'
const SCHEME = 'media'

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])
// المعرّف من الاسم السابق، ويبقى كما هو حتى يحل المثبّت الجديد محل القديم
app.setAppUserModelId('app.qasqasha.desktop')
if (process.env.MIQSAS_USER_DATA) app.setPath('userData', process.env.MIQSAS_USER_DATA)

let win: BrowserWindow | null = null
let store: Store
let operations: Operations
let root = ''
let recovered = 0
let jobsRunning = 0
let quitting = false

const clips = new Map<string, ScannedClip>()
const infos = new Map<string, Promise<MediaInfo>>()
const waves = new Map<string, Promise<number[]>>()
const proxies = new Map<string, { done: Promise<string>; abort: AbortController }>()
const thumbJobs = new Map<string, AbortController>()
const cacheDir = (): string => path.join(app.getPath('temp'), `miqsas-${process.pid}`)

const send = (channel: string, payload: unknown): void => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

function clipOf(id: string): ScannedClip {
  const c = clips.get(id)
  if (!c) throw new UserError('لم يعد هذا المقطع في القائمة. حدّث القائمة ثم أعد المحاولة.')
  return c
}

const publicClip = ({ path: _path, ...clip }: ScannedClip): Clip => clip

function infoOf(id: string): Promise<MediaInfo> {
  let p = infos.get(id)
  if (!p) {
    p = probe(clipOf(id).path)
    p.catch(() => infos.delete(id))
    infos.set(id, p)
  }
  return p
}

function waveOf(id: string): Promise<number[]> {
  let p = waves.get(id)
  if (!p) {
    // قراءة صوت تسجيل ضخم كاملاً تشغل القرص دقائق، والشريط يكفي دون الموجة
    if (clipOf(id).size > 8 * 1024 ** 3) return Promise.resolve([])
    p = infoOf(id).then((info) => waveform(clipOf(id).path, info, 400))
    p.catch(() => waves.delete(id))
    waves.set(id, p)
  }
  return p
}

function proxyOf(id: string): Promise<string> {
  const existing = proxies.get(id)
  if (existing) return existing.done
  const abort = new AbortController()
  const done = (async () => {
    const info = await infoOf(id)
    await fs.mkdir(cacheDir(), { recursive: true })
    const out = path.join(cacheDir(), `${id}.mp4`)
    const report = (progress: number): void => send('proxy', { clipId: id, progress })
    const file = clipOf(id).path
    await buildProxy(file, out, info, abort.signal, report).catch((e) => {
      if (abort.signal.aborted) throw e
      return buildProxy(file, out, info, abort.signal, report, true)
    })
    return out
  })()
  done.catch(() => proxies.delete(id))
  proxies.set(id, { done, abort })
  return done
}

/** يغلق كل ما يقرأ الملف قبل نقله أو قصه */
async function release(id: string): Promise<void> {
  thumbJobs.get(id)?.abort()
  thumbJobs.delete(id)
  const proxy = proxies.get(id)
  proxy?.abort.abort()
  proxies.delete(id)
  const file = clips.get(id)?.path
  if (file) await releaseFile(file)
  await proxy?.done.then((f) => fs.rm(f, { force: true })).catch(() => {})
}

function forget(id: string): void {
  clips.delete(id)
  infos.delete(id)
  waves.delete(id)
}

async function wrap<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await fn() }
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e)
    return { ok: false, error: describeError(e) }
  }
}

// ——— طابور واحد لكل ما يغيّر الملفات، فلا تتداخل عمليتان ———

let chain: Promise<unknown> = Promise.resolve()
let counter = 0

function serial<T>(fn: () => Promise<T>): Promise<T> {
  jobsRunning++
  const next = chain.then(fn).finally(() => {
    jobsRunning--
    if (quitting && jobsRunning === 0) app.quit()
  })
  chain = next.catch(() => {})
  return next
}

const KIND_LABEL: Record<OpKind, string> = { cut: 'قص', rename: 'تسمية', keep: 'إبقاء', discard: 'استبعاد' }

function undoLabel(): string | null {
  const op = store.lastUndoable()
  return op ? `${KIND_LABEL[op.kind]} «${op.name}»` : null
}

function enqueue(
  kind: OpKind,
  id: string,
  title: string,
  work: (clip: ScannedClip, progress: (r: number) => void) => Promise<OpRecord>
): string {
  const clip = clipOf(id)
  const base: JobUpdate = { id: `job-${++counter}`, kind, clipId: id, title, status: 'queued', progress: 0 }
  send('job', base)
  void serial(async () => {
    send('job', { ...base, status: 'running' })
    try {
      await release(id)
      const op = await work(clip, (progress) => send('job', { ...base, status: 'running', progress }))
      forget(id)
      send('job', {
        ...base,
        kind: op.kind,
        status: 'done',
        progress: 1,
        disposal: op.disposal?.method,
        finalName: op.output ? path.parse(op.output.path).name : undefined,
        totals: { ...store.totals },
        undoLabel: undoLabel()
      } satisfies JobUpdate)
    } catch (e) {
      if (!(e instanceof UserError)) console.error(e)
      send('job', { ...base, status: 'failed', error: describeError(e) } satisfies JobUpdate)
    }
  })
  return base.id
}

// لا نقبل الأوامر إلا من صفحة التطبيق نفسها
const fromApp = (e: IpcMainEvent | IpcMainInvokeEvent): boolean =>
  !!win && !win.isDestroyed() && e.senderFrame === win.webContents.mainFrame

const handle = (channel: string, fn: (e: IpcMainInvokeEvent, ...args: any[]) => unknown): void =>
  ipcMain.handle(channel, (e, ...args) => {
    if (!fromApp(e)) throw new Error('forbidden')
    return fn(e, ...args)
  })
const on = (channel: string, fn: (e: IpcMainEvent, ...args: any[]) => unknown): void => {
  ipcMain.on(channel, (e, ...args) => void (fromApp(e) && fn(e, ...args)))
}

function registerIpc(): void {
  handle('state', () => ({
    settings: store.settings,
    totals: store.totals,
    lastRoot: store.lastRoot,
    undoLabel: undoLabel(),
    platform: process.platform,
    version: app.getVersion(),
    recovered
  }))

  handle('choose-folder', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'اختر مجلد اللقطات',
      buttonLabel: 'افتح المجلد',
      defaultPath: store.lastRoot ?? app.getPath('videos'),
      properties: ['openDirectory']
    })
    return r.canceled ? null : r.filePaths[0]
  })

  handle('open-folder', (_e, folder: string) =>
    wrap<OpenedFolder>(() =>
      // بعد انتهاء العمليات الجارية، وإلا عددنا ملفاً في منتصف استبداله
      serial(async () => {
        const dir = path.resolve(folder)
        const s = await fs.stat(dir).catch(() => null)
        if (!s?.isDirectory()) throw new UserError('لم نجد هذا المجلد. قد يكون نُقل أو أن القرص غير موصول.')
        const result = await scan(dir, store)
        for (const id of [...clips.keys()]) {
          await release(id)
          forget(id)
        }
        for (const c of result.clips) clips.set(c.id, c)
        root = dir
        await store.setLastRoot(dir)
        return {
          root: dir,
          rootName: path.basename(dir) || dir,
          clips: result.clips.map(publicClip),
          reviewed: result.reviewed
        }
      })
    )
  )

  handle('probe', (_e, id: string) => wrap(() => infoOf(id)))
  handle('waveform', (_e, id: string) => waveOf(id).catch(() => []))
  handle('keyframe', async (_e, id: string, time: number) => {
    try {
      return await keyframeBefore(clipOf(id).path, time, await infoOf(id))
    } catch {
      return time
    }
  })
  handle('proxy', (_e, id: string) =>
    wrap(async () => {
      await proxyOf(id)
      return `${SCHEME}://proxy/${id}`
    })
  )
  on('thumbs', async (_e, id: string, count: number) => {
    for (const [other, ctl] of thumbJobs) if (other !== id) ctl.abort()
    if (!clips.has(id)) return
    thumbJobs.get(id)?.abort()
    const ctl = new AbortController()
    thumbJobs.set(id, ctl)
    try {
      await thumbnails(clipOf(id).path, await infoOf(id), Math.min(60, count), ctl.signal, (index, jpeg) =>
        send('thumb', { clipId: id, index, url: `data:image/jpeg;base64,${jpeg.toString('base64')}` })
      )
    } catch {
      // الشريط يبقى ورقاً فارغاً، ولا يمنع ذلك القص
    }
  })
  on('prefetch', (_e, id: string) => {
    if (!clips.has(id)) return
    infoOf(id)
      .then((info) => {
        void waveOf(id).catch(() => {})
        if (info.needsProxy) void proxyOf(id).catch(() => {})
      })
      .catch(() => {})
  })

  handle('commit', (_e, r: CommitRequest) =>
    enqueue('cut', r.clipId, r.name, async (clip, progress) => {
      const info = await infoOf(r.clipId)
      return operations.commit(
        { file: clip.path, root, size: clip.size, name: r.name, selection: r.selection, mode: r.mode, info },
        progress
      )
    })
  )
  handle('keep', (_e, id: string) =>
    enqueue('keep', id, clipOf(id).title, (clip) => operations.keep(clip.path, root))
  )
  handle('discard', (_e, id: string) =>
    enqueue('discard', id, clipOf(id).title, (clip) => operations.discard(clip.path, root, clip.size))
  )

  handle('undo', (_e, opId?: string) =>
    wrap<UndoResult>(() =>
      serial(async () => {
        const { op, file } = await operations.undo(opId)
        const clip = await toClip(file, op.root)
        clips.set(clip.id, clip)
        infos.delete(clip.id)
        waves.delete(clip.id)
        return {
          clip: publicClip(clip),
          kind: op.kind,
          at: op.at,
          name: op.kind === 'cut' || op.kind === 'rename' ? op.name : '',
          selection: op.selection,
          root: op.root,
          totals: { ...store.totals },
          undoLabel: undoLabel()
        }
      })
    )
  )

  handle('history', () => operations.history(root))
  on('show-output', (_e, opId: string) => {
    const file = store.doneOp(opId)?.output?.path
    if (file) shell.showItemInFolder(file)
  })

  handle('settings', (_e, patch: Partial<Settings>) => store.patchSettings(patch))
  on('open-bin', () => void shell.openExternal('shell:RecycleBinFolder').catch(() => {}))
  on('reveal', () => root && void shell.openPath(root))
}

const MIN = { width: 1100, height: 660 }

/** لا يزيد الحد الأدنى على الشاشة التي فيها النافذة، وإلا خرجت أزرار القرار من أسفلها */
function limitSize(): void {
  if (!win || win.isDestroyed()) return
  const { width, height } = screen.getDisplayMatching(win.getBounds()).workAreaSize
  win.setMinimumSize(Math.min(MIN.width, width), Math.min(MIN.height, height))
}

function createWindow(): void {
  const area = screen.getPrimaryDisplay().workAreaSize
  win = new BrowserWindow({
    width: Math.min(1360, area.width),
    height: Math.min(860, area.height),
    show: false,
    backgroundColor: MAT,
    title: 'مقصاص',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: MAT, symbolColor: '#efe7da', height: 52 },
    webPreferences: {
      preload: path.join(import.meta.dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      spellcheck: false,
      // يتيح التبديل بين مسارات الصوت أثناء المعاينة
      enableBlinkFeatures: 'AudioVideoTracks',
      autoplayPolicy: 'no-user-gesture-required'
    }
  })
  win.setMenuBarVisibility(false)
  limitSize()
  win.on('moved', limitSize)
  win.once('ready-to-show', () => win?.show())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.on('close', (e) => {
    if (jobsRunning > 0 && !quitting) {
      // نُكمل القص الجاري ثم نغلق، بدل قطعه في منتصفه
      e.preventDefault()
      quitting = true
      win?.hide()
    }
  })
  win.on('closed', () => {
    win = null
  })
  const dev = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
  if (dev) void win.loadURL(dev)
  else void win.loadFile(path.join(import.meta.dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!win) return
    quitting = false
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })
  void app.whenReady().then(async () => {
    nativeTheme.themeSource = 'dark'
    // التطبيق لا يحتاج الشبكة، وهذا يمنع تنزيل قواميس التدقيق الإملائي
    session.defaultSession.setSpellCheckerEnabled(false)
    // ولا يحتاج كاميرا ولا موقعاً ولا إشعارات
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, done) => done(false))
    session.defaultSession.setPermissionCheckHandler(() => false)
    setFfmpegDir(
      app.isPackaged
        ? [path.join(process.resourcesPath, 'ffmpeg')]
        : [process.env.MIQSAS_FFMPEG_DIR ?? '', path.join(app.getAppPath(), 'vendor/ffmpeg')]
    )
    const userData = app.getPath('userData')
    await adoptState(process.env.MIQSAS_OLD_DATA ?? path.join(app.getPath('appData'), 'قصقصها'), userData)
    store = new Store(path.join(userData, 'state.json'))
    await store.load()
    operations = new Operations(store, new Disposer((f) => shell.trashItem(f)))
    recovered = await operations.recover()
    protocol.handle(SCHEME, async (request) => {
      const url = new URL(request.url)
      const id = url.pathname.slice(1)
      const file = url.host === 'proxy' ? await proxies.get(id)?.done.catch(() => undefined) : clips.get(id)?.path
      return file ? serveFile(file, request) : new Response(null, { status: 404 })
    })
    registerIpc()
    createWindow()
    screen.on('display-metrics-changed', limitSize)
  })
  app.on('window-all-closed', () => {
    if (jobsRunning === 0) app.quit()
    else quitting = true
  })
  app.on('quit', () => {
    void fs.rm(cacheDir(), { recursive: true, force: true }).catch(() => {})
  })
}
