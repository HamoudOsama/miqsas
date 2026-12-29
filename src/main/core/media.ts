import path from 'node:path'
import type { CutMode, MediaInfo } from '../../shared/types'
import { UserError } from './errors'
import { FfmpegError, input, progressParser, run } from './ffmpeg'

const CHROMIUM_VIDEO = new Set(['h264', 'hevc', 'av1', 'vp8', 'vp9'])
const CHROMIUM_AUDIO = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac', 'pcm_s16le', 'pcm_s24le', 'pcm_f32le'])
const CHROMIUM_CONTAINER = new Set(['.mp4', '.m4v', '.mov', '.mkv', '.webm'])

interface ProbeStream {
  codec_type: string
  codec_name?: string
  width?: number
  height?: number
  avg_frame_rate?: string
  pix_fmt?: string
  channels?: number
  duration?: string
  tags?: Record<string, string>
  disposition?: { attached_pic?: number }
}

export async function probe(file: string): Promise<MediaInfo> {
  let json: { streams?: ProbeStream[]; format?: { duration?: string; start_time?: string; bit_rate?: string } }
  try {
    json = JSON.parse(
      (await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', ...input(file)])).toString()
    )
  } catch (e) {
    if (!(e instanceof FfmpegError)) throw e
    throw new UserError('تعذرت قراءة هذا المقطع. قد يكون تالفاً أو ما زال قيد التسجيل.')
  }
  const streams = json.streams ?? []
  const video = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic)
  const duration = Number(json.format?.duration ?? video?.duration)
  if (!video || !(duration > 0)) throw new UserError('لا يحوي هذا الملف فيديو صالحاً للعرض.')
  const [n, d] = (video.avg_frame_rate ?? '0/1').split('/').map(Number)
  const audio = streams
    .filter((s) => s.codec_type === 'audio')
    .map((s, index) => ({
      index,
      codec: s.codec_name ?? '',
      channels: s.channels ?? 0,
      title: trackTitle(s.tags)
    }))
  return {
    duration,
    startTime: Number(json.format?.start_time) || 0,
    width: video.width ?? 0,
    height: video.height ?? 0,
    fps: d ? n / d : 0,
    videoCodec: video.codec_name ?? '',
    tenBit: /10/.test(video.pix_fmt ?? ''),
    bitrate: Number(json.format?.bit_rate) || 0,
    audio,
    needsProxy:
      !CHROMIUM_CONTAINER.has(path.extname(file).toLowerCase()) ||
      !CHROMIUM_VIDEO.has(video.codec_name ?? '') ||
      (audio.length > 0 && !CHROMIUM_AUDIO.has(audio[0].codec))
  }
}

function trackTitle(tags: Record<string, string> = {}): string {
  const t = tags.title || tags.name || tags.handler_name || ''
  return /handler|^(core media|gpac|mainconcept)/i.test(t) ? '' : t.trim()
}

/** أقرب إطار مفتاحي عند اللحظة أو قبلها. النسخ المباشر لا يبدأ إلا من إطار كهذا. */
export async function keyframeBefore(file: string, time: number, info: MediaInfo): Promise<number> {
  if (time <= 0.02) return 0
  const read = async (interval: string): Promise<number[]> => {
    const out = await run('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0', '-read_intervals', interval,
      '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0', ...input(file)
    ])
    return out
      .toString()
      .split('\n')
      .map((l) => l.trim().split(','))
      .filter((c) => c[1]?.startsWith('K') && Number.isFinite(Number(c[0])))
      .map((c) => Number(c[0]) - info.startTime)
      .filter((t) => t <= time + 0.002)
  }
  // نافذة صغيرة تكفي معظم التسجيلات، ثم نوسعها للملفات ذات الإطارات المتباعدة
  for (const window of [2, 8, 30, Infinity]) {
    const from = Math.max(0, time - window)
    const keys = await read(`${(from + info.startTime).toFixed(3)}%${(time + info.startTime + 0.2).toFixed(3)}`)
    if (keys.length) return Math.max(0, Math.max(...keys))
    if (from === 0) break
  }
  return 0
}

const f = (n: number): string => Math.max(0, n).toFixed(6)

function muxArgs(file: string): string[] {
  const ext = path.extname(file).toLowerCase()
  return ['.mp4', '.m4v', '.mov'].includes(ext) ? ['-movflags', '+faststart'] : []
}

export interface CutPlan {
  /** البداية الفعلية في الملف الأصلي */
  start: number
  end: number
  mode: CutMode
}

export async function planCut(
  file: string,
  info: MediaInfo,
  start: number,
  end: number,
  mode: CutMode
): Promise<CutPlan> {
  // WebM لا يقبل H.264/HEVC فيُنسخ كما هو دائماً
  const effective = path.extname(file).toLowerCase() === '.webm' ? 'fast' : mode
  return {
    start: effective === 'fast' ? await keyframeBefore(file, start, info) : start,
    end: Math.min(end, info.duration),
    mode: effective
  }
}

export async function cut(
  source: string,
  output: string,
  info: MediaInfo,
  plan: CutPlan,
  onProgress: (ratio: number) => void
): Promise<void> {
  const duration = plan.end - plan.start
  const base = (codec: string[]): string[] => [
    '-hide_banner', '-v', 'error', '-nostdin', '-n',
    // هامش ملّي ثانيتين يمنع التقريب من القفز إلى الإطار المفتاحي السابق أو التالي
    '-ss', f(plan.start - 0.002), ...input(source), '-t', f(duration + 0.002),
    // كل مسارات الصوت، لا المسار الأول وحده
    '-map', '0:v:0', '-map', '0:a?',
    ...(path.extname(output).toLowerCase() === '.mkv' ? ['-map', '0:s?'] : []),
    '-map_metadata', '0', '-map_chapters', '-1',
    '-c', 'copy', ...codec,
    '-avoid_negative_ts', 'make_zero', '-max_muxing_queue_size', '4096',
    ...muxArgs(output), '-progress', 'pipe:1', output
  ]
  const exec = (codec: string[]): Promise<Buffer> =>
    run('ffmpeg', base(codec), { onStdout: progressParser(duration, onProgress) })

  if (plan.mode === 'fast') {
    await exec(['-copypriorss', '0'])
    return
  }
  const { promises: fs } = await import('node:fs')
  const encoders = await availableEncoders(info)
  for (const [i, enc] of encoders.entries()) {
    try {
      await exec(['-copypriorss', '0', ...encoderArgs(enc, info)])
      return
    } catch (e) {
      if (i === encoders.length - 1 || !(e instanceof FfmpegError)) throw e
      await fs.rm(output, { force: true }) // ملف مؤقت ناقص من مرمّز لم يعمل
    }
  }
}

const probedEncoders = new Map<string, boolean>()

async function availableEncoders(info: MediaInfo): Promise<string[]> {
  const family = info.videoCodec === 'h264' && !info.tenBit ? 'h264' : 'hevc'
  const software = family === 'h264' ? 'libx264' : 'libx265'
  const list: string[] = []
  for (const vendor of ['nvenc', 'amf', 'qsv']) {
    const enc = `${family}_${vendor}`
    if (!probedEncoders.has(enc)) {
      const works = await run('ffmpeg', [
        '-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=640x360:r=30', '-frames:v', '3', '-c:v', enc, '-f', 'null', '-'
      ]).then(() => true, () => false)
      probedEncoders.set(enc, works)
    }
    if (probedEncoders.get(enc)) list.push(enc)
  }
  return [...list, software]
}

function encoderArgs(enc: string, info: MediaInfo): string[] {
  const pix = info.tenBit ? (enc.startsWith('lib') ? 'yuv420p10le' : 'p010le') : enc.endsWith('_qsv') ? 'nv12' : 'yuv420p'
  const quality = enc.endsWith('_nvenc')
    ? ['-preset', 'p5', '-rc', 'vbr', '-cq', '21', '-b:v', '0']
    : enc.endsWith('_amf')
      ? ['-quality', 'quality', '-rc', 'cqp', '-qp_i', '20', '-qp_p', '22']
      : enc.endsWith('_qsv')
        ? ['-preset', 'medium', '-global_quality', '21']
        : enc === 'libx265'
          ? ['-preset', 'fast', '-crf', '21', '-x265-params', 'log-level=error']
          : ['-preset', 'fast', '-crf', '19']
  return [
    '-c:v', enc, ...quality, '-pix_fmt', pix, '-fps_mode', 'passthrough',
    ...(enc.includes('hevc') || enc === 'libx265' ? ['-tag:v', 'hvc1'] : [])
  ]
}

/** لا يُمس الأصل قبل أن ينجح هذا الفحص */
export async function verify(file: string, source: MediaInfo, plan: CutPlan): Promise<MediaInfo> {
  const bad = (why: string): never => {
    throw new UserError(`لم يجتز المقطع الجديد فحص السلامة (${why}). الأصل لم يتغير.`)
  }
  const info = await probe(file).catch(() => bad('الملف لا يُقرأ'))
  const expected = plan.end - plan.start
  const tolerance = Math.max(0.75, expected * 0.02)
  if (Math.abs(info.duration - expected) > tolerance) bad('المدة غير مطابقة')
  if (info.audio.length !== source.audio.length) bad('مسارات الصوت ناقصة')
  if (info.width !== source.width || info.height !== source.height) bad('أبعاد الصورة تغيرت')

  // قراءة الملف كاملاً، ثم فك ترميز فعلي لأوله وآخره
  await run('ffmpeg', ['-v', 'error', '-nostdin', ...input(file), '-map', '0:v', '-map', '0:a?', '-c', 'copy', '-f', 'null', '-'])
    .catch(() => bad('الملف غير مكتمل'))
  const [head, tail] = await Promise.all([
    decodedFrames(file, []),
    decodedFrames(file, ['-ss', f(Math.max(0, info.duration - 2))])
  ])
  if (!head) bad('الصورة لا تُعرض')
  if (!tail) bad('نهاية المقطع لا تُعرض')
  return info
}

async function decodedFrames(file: string, seek: string[]): Promise<number> {
  const out = await run('ffmpeg', [
    '-v', 'error', '-nostdin', ...seek, ...input(file), '-t', '1.5', '-map', '0:v:0', '-f', 'null', '-progress', 'pipe:1', '-'
  ]).catch(() => Buffer.from(''))
  const frames = [...out.toString().matchAll(/^frame=\s*(\d+)/gm)].map((m) => Number(m[1]))
  return Math.max(0, ...frames)
}

export async function waveform(file: string, info: MediaInfo, buckets: number, signal?: AbortSignal): Promise<number[]> {
  if (!info.audio.length) return []
  const RATE = 4000
  const peaks = new Float32Array(buckets)
  const perBucket = Math.max(1, (info.duration * RATE) / buckets)
  let i = 0
  let odd: Buffer | null = null
  await run(
    'ffmpeg',
    ['-v', 'error', '-nostdin', ...input(file), '-map', '0:a:0', '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'],
    {
      signal,
      background: true,
      onStdout(chunk) {
        const data = odd ? Buffer.concat([odd, chunk]) : chunk
        const usable = data.length & ~1
        for (let p = 0; p < usable; p += 2, i++) {
          const b = Math.min(buckets - 1, Math.floor(i / perBucket))
          const v = Math.abs(data.readInt16LE(p)) / 32768
          if (v > peaks[b]) peaks[b] = v
        }
        odd = usable < data.length ? data.subarray(usable) : null
      }
    }
  )
  const max = Math.max(0.05, ...peaks)
  return Array.from(peaks, (v) => Math.round((v / max) * 1000) / 1000)
}

export async function thumbnails(
  file: string,
  info: MediaInfo,
  count: number,
  signal: AbortSignal,
  onThumb: (index: number, jpeg: Buffer) => void
): Promise<void> {
  let next = 0
  // من الوسط إلى الأطراف لا يهم هنا؛ الترتيب الزمني يعطي إحساس الشريط وهو يُفرد
  const worker = async (): Promise<void> => {
    while (next < count && !signal.aborted) {
      const index = next++
      const t = (info.duration * (index + 0.5)) / count
      try {
        const jpeg = await run(
          'ffmpeg',
          ['-v', 'error', '-nostdin', '-noaccurate_seek', '-ss', f(t), ...input(file), '-map', '0:v:0', '-frames:v', '1',
            '-vf', 'scale=-2:96', '-q:v', '6', '-f', 'image2pipe', '-c:v', 'mjpeg', '-'],
          { signal, background: true }
        )
        if (jpeg.length) onThumb(index, jpeg)
      } catch {
        if (signal.aborted) return
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
}

/** نسخة معاينة مؤقتة لما لا يشغّله Chromium. لا علاقة لها بالملف الناتج. */
export async function buildProxy(
  file: string,
  output: string,
  info: MediaInfo,
  signal: AbortSignal,
  onProgress: (ratio: number) => void,
  forceEncode = false
): Promise<void> {
  const copy = info.videoCodec === 'h264' && !info.tenBit && !forceEncode
  await run(
    'ffmpeg',
    ['-v', 'error', '-nostdin', '-y', ...input(file), '-map', '0:v:0', '-map', '0:a?',
      ...(copy
        ? ['-c:v', 'copy']
        : ['-vf', "scale=-2:'min(720,ih)'", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-g', '30', '-pix_fmt', 'yuv420p']),
      '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-progress', 'pipe:1', output],
    { signal, background: true, onStdout: progressParser(info.duration, onProgress) }
  )
}
