/*
 * ينزّل FFmpeg لنظام Windows إلى vendor/ffmpeg ليُرفق مع التطبيق.
 * الإصدار 7.1.1 مقصود: مرمّز NVIDIA في الإصدار 8 يتطلب تعريفات أحدث مما لدى كثير من اللاعبين.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'

const VERSION = '7.1.1'
const NAME = `ffmpeg-${VERSION}-full_build-shared`
const URL = `https://github.com/GyanD/codexffmpeg/releases/download/${VERSION}/${NAME}.zip`
const SHA256 = '9f28727e8b472a04c1d2e520aaa425dca82721b995139b35710091130ea6e699'

const vendor = path.resolve('vendor')
const target = path.join(vendor, 'ffmpeg')
if (existsSync(path.join(target, 'ffmpeg.exe'))) {
  console.log('FFmpeg موجود مسبقاً')
  process.exit(0)
}
await fs.mkdir(vendor, { recursive: true })
const zip = process.env.FFMPEG_ZIP ?? path.join(vendor, `${NAME}.zip`)
if (!existsSync(zip)) {
  const res = await fetch(URL)
  if (!res.ok) throw new Error(`تعذر التنزيل: ${res.status}`)
  await fs.writeFile(zip, Buffer.from(await res.arrayBuffer()))
}
const actual = createHash('sha256').update(await fs.readFile(zip)).digest('hex')
if (actual !== SHA256) throw new Error(`بصمة غير متوقعة لملف FFmpeg: ${actual}`)

// tar في Windows 10 وما بعده يفك ملفات zip
if (process.platform === 'win32') execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', zip, '-C', vendor])
else execFileSync('unzip', ['-qo', zip, '-d', vendor])

const from = path.join(vendor, NAME)
await fs.mkdir(target, { recursive: true })
for (const f of await fs.readdir(path.join(from, 'bin'))) {
  if (f !== 'ffplay.exe') await fs.copyFile(path.join(from, 'bin', f), path.join(target, f))
}
await fs.copyFile(path.join(from, 'LICENSE'), path.join(target, 'LICENSE.txt'))
await fs.rm(from, { recursive: true, force: true })
console.log(`FFmpeg ${VERSION} جاهز`)
