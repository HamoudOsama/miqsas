/*
 * ينزّل FFmpeg لنظام Windows إلى vendor/ffmpeg ليُرفق مع التطبيق.
 * بناء مؤرخ لا يتغير من BtbN/FFmpeg-Builds، يحفظونه سنتين لأنه آخر بناء في شهره.
 * فرع 8.1 مبني بواجهة NVENC 11.1، فيعمل مع تعريفات NVIDIA القديمة أيضاً.
 * حدّثه دورياً: ثغرات FFmpeg تُستغل بفتح فيديو خبيث. البصمة من checksums.sha256 في صفحة الإصدار.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'

const TAG = 'autobuild-2026-11-30-12-45'
const VERSION = 'n8.1.3-1018-g945159fc5b'
const NAME = `ffmpeg-${VERSION}-win64-gpl-shared-8.1`
const URL = `https://github.com/BtbN/FFmpeg-Builds/releases/download/${TAG}/${NAME}.zip`
const SHA256 = 'c857d67074b27ebbe31f22aaffea840dbf471d199c141b7fa89f1f18c28c4022'

const vendor = path.resolve('vendor')
const target = path.join(vendor, 'ffmpeg')
const stamp = path.join(target, 'VERSION.txt')
if (existsSync(stamp) && (await fs.readFile(stamp, 'utf8')).trim() === NAME) {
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
await fs.rm(target, { recursive: true, force: true }) // إصدار سابق
await fs.mkdir(target, { recursive: true })
for (const f of await fs.readdir(path.join(from, 'bin'))) {
  if (f !== 'ffplay.exe') await fs.copyFile(path.join(from, 'bin', f), path.join(target, f))
}
await fs.copyFile(path.join(from, 'LICENSE.txt'), path.join(target, 'LICENSE.txt'))
await fs.writeFile(stamp, `${NAME}\n`)
await fs.rm(from, { recursive: true, force: true })
console.log(`FFmpeg ${VERSION} جاهز`)
