import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { UserError } from './errors'

let dir = ''

export function setFfmpegDir(candidates: string[]): void {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  dir = candidates.find((d) => d && existsSync(path.join(d, exe))) ?? ''
}

/**
 * الملف قد يأتي من أي مكان، ومحتواه قد يخالف امتداده: قائمة تشغيل باسم ‎.mp4 مثلاً تجعل FFmpeg يفتح
 * ملفات أخرى أو روابط. فلا نقبل إلا حاويات الفيديو المدعومة، ولا نفتح غير الملف نفسه.
 */
export const input = (file: string): string[] => [
  '-protocol_whitelist', 'file',
  '-format_whitelist', 'mov,matroska,avi,flv,mpegts,asf',
  '-i', file
]

export class FfmpegError extends Error {}

const active = new Set<{ args: string[]; kill: () => void; closed: Promise<void> }>()

/**
 * يوقف كل ما يقرأ الملف وينتظر إغلاقه فعلاً. FFmpeg على Windows يقفل الملف الذي يقرؤه،
 * فلا يمكن نقله إلى السلة قبل ذلك.
 */
export async function releaseFile(file: string): Promise<void> {
  const users = [...active].filter((a) => a.args.includes(file))
  for (const u of users) u.kill()
  await Promise.all(users.map((u) => u.closed))
}

interface RunOptions {
  signal?: AbortSignal
  onStdout?: (chunk: Buffer) => void
  /** أولوية منخفضة حتى لا تتقطع المشاهدة أثناء العمل في الخلفية */
  background?: boolean
}

export function run(tool: 'ffmpeg' | 'ffprobe', args: string[], opts: RunOptions = {}): Promise<Buffer> {
  // دون مسار كامل يبحث Windows في المجلد الحالي أولاً، وقد يجد فيه ffmpeg.exe مزروعاً
  if (!dir && process.platform === 'win32') {
    return Promise.reject(new UserError('ملفات FFmpeg ناقصة. أعد تثبيت التطبيق.'))
  }
  return new Promise((resolve, reject) => {
    const exe = process.platform === 'win32' ? `${tool}.exe` : tool
    const child = spawn(dir ? path.join(dir, exe) : exe, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      signal: opts.signal
    })
    const entry = {
      args,
      kill: () => void child.kill('SIGKILL'),
      closed: new Promise<void>((r) => {
        child.once('close', () => r())
        child.once('error', () => child.pid === undefined && r())
      })
    }
    active.add(entry)
    void entry.closed.then(() => active.delete(entry))
    if (opts.background && child.pid) {
      import('node:os').then((os) => {
        try {
          os.setPriority(child.pid!, os.constants.priority.PRIORITY_BELOW_NORMAL)
        } catch {
          // انتهت العملية قبل ضبط أولويتها
        }
      })
    }
    const out: Buffer[] = []
    let err = ''
    child.stdout.on('data', (c: Buffer) => (opts.onStdout ? opts.onStdout(c) : out.push(c)))
    child.stderr.on('data', (c: Buffer) => {
      err = (err + c.toString()).slice(-4000)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(out))
      else if (/No space left on device/i.test(err)) reject(Object.assign(new Error(err), { code: 'ENOSPC' }))
      else reject(new FfmpegError(err.trim() || `${tool} exited with ${code}`))
    })
  })
}

/** يحول مخرجات ‎-progress إلى نسبة بين 0 و1 */
export function progressParser(duration: number, cb: (ratio: number) => void): (chunk: Buffer) => void {
  let rest = ''
  return (chunk) => {
    const lines = (rest + chunk.toString()).split('\n')
    rest = lines.pop() ?? ''
    for (const line of lines) {
      const m = /^out_time_us=(\d+)/.exec(line)
      if (m && duration > 0) cb(Math.min(1, Number(m[1]) / 1e6 / duration))
    }
  }
}
