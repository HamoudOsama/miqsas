import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

let dir = ''

export function setFfmpegDir(candidates: string[]): void {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  dir = candidates.find((d) => d && existsSync(path.join(d, exe))) ?? ''
}

export class FfmpegError extends Error {}

interface RunOptions {
  signal?: AbortSignal
  onStdout?: (chunk: Buffer) => void
  /** أولوية منخفضة حتى لا تتقطع المشاهدة أثناء العمل في الخلفية */
  background?: boolean
}

export function run(tool: 'ffmpeg' | 'ffprobe', args: string[], opts: RunOptions = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const exe = process.platform === 'win32' ? `${tool}.exe` : tool
    const child = spawn(dir ? path.join(dir, exe) : exe, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      signal: opts.signal
    })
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
