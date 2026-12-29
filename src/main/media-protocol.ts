import { createReadStream, promises as fs } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'

const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm'
}

/** يخدم الملف مع دعم Range، وبدونه لا يستطيع المشغل القفز داخل المقطع */
export async function serveFile(file: string, request: Request): Promise<Response> {
  let size: number
  try {
    size = (await fs.stat(file)).size
  } catch {
    return new Response(null, { status: 404 })
  }
  const headers = new Headers({
    'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store'
  })
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
  let start = 0
  let end = size - 1
  if (m && (m[1] || m[2])) {
    if (m[1]) {
      start = Number(m[1])
      if (m[2]) end = Math.min(end, Number(m[2]))
    } else start = Math.max(0, size - Number(m[2]))
    if (start > end) {
      headers.set('Content-Range', `bytes */${size}`)
      return new Response(null, { status: 416, headers })
    }
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
  }
  headers.set('Content-Length', String(end - start + 1))
  const stream = createReadStream(file, { start, end, highWaterMark: 512 * 1024 })
  request.signal.addEventListener('abort', () => stream.destroy())
  return new Response(Readable.toWeb(stream) as ReadableStream, { status: m ? 206 : 200, headers })
}
