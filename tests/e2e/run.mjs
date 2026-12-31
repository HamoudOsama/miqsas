/*
 * يقود التطبيق الحقيقي بمقاطع حقيقية ويتحقق من الملفات على القرص بعد كل قرار.
 * على Windows يختبر سلة المحذوفات الفعلية وتاريخ الإنشاء.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron } from 'playwright-core'

const WIN = process.platform === 'win32'
const FF = process.env.MIQSAS_FFMPEG_DIR ?? (WIN ? path.resolve('vendor/ffmpeg') : '')
const tool = (t) => (FF ? path.join(FF, t + (WIN ? '.exe' : '')) : t)
const shots = path.resolve(process.env.SHOTS ?? 'out/shots')
await fs.mkdir(shots, { recursive: true })

const base = await fs.mkdtemp(path.join(process.env.E2E_DIR ?? os.homedir(), 'miqsas-e2e-'))
const root = path.join(base, 'لقطات الألعاب')
const userData = path.join(base, 'data')
const OLD = new Date('2025-02-03T04:05:06.700Z')
const hash = async (f) => createHash('sha1').update(await fs.readFile(f)).digest('hex')

const video = async (file, src, extra = [], tracks = 1, seconds = 40) => {
  const out = path.join(root, file)
  await fs.mkdir(path.dirname(out), { recursive: true })
  // توليد المقاطع أبطأ ما في الاختبار، فنحتفظ بها بين التشغيلات إن طُلب
  const cached = process.env.SAMPLES && path.join(process.env.SAMPLES, path.basename(file))
  if (cached && existsSync(cached)) {
    await fs.copyFile(cached, out)
    return out
  }
  const audio = Array.from({ length: tracks }, (_, i) => [
    '-f', 'lavfi', '-i', `aevalsrc='0.5*sin(${220 * (i + 1)}*2*PI*t)*pow(abs(sin(t*${0.5 + i * 0.3})),6)+0.04*random(0)':d=${seconds}`
  ]).flat()
  execFileSync(tool('ffmpeg'), [
    '-v', 'error', '-y', '-f', 'lavfi', '-i', `${src},format=yuv420p`, ...audio, '-t', String(seconds),
    '-map', '0', ...Array.from({ length: tracks }, (_, i) => ['-map', String(i + 1)]).flat(),
    '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '120', '-c:a', 'aac', ...extra, out
  ])
  if (cached) {
    await fs.mkdir(process.env.SAMPLES, { recursive: true })
    await fs.copyFile(out, cached)
  }
  return out
}
const A = await video('Valorant/Valorant 2025.02.03 - 04.05.06.07.DVR.mp4', 'mandelbrot=s=1280x720:r=30')
const B = await video('Rocket League/Replay 2025-02-01 22-10-41.mkv', 'gradients=s=1280x720:r=30:d=40:speed=0.05:c0=0xff5a1f:c1=0x1f7a68:c2=0xffd05c:nb_colors=3',
  ['-metadata:s:a:0', 'title=اللعبة', '-metadata:s:a:1', 'title=المايك', '-metadata:s:a:2', 'title=Discord'], 3)
const C = await video('Valorant/Valorant 2025.01.12 - 20.11.02.01.DVR.mp4', 'testsrc2=s=1280x720:r=30')
const D = await video('ملف قديم.avi', 'testsrc2=s=640x360:r=30', ['-c:v', 'mpeg4', '-c:a', 'mp3'], 1, 12)
const order = [A, B, C, D]
for (const [i, f] of order.entries()) {
  const t = new Date(OLD.getTime() - i * 86_400_000)
  await fs.utimes(f, t, t)
}
// الحالة في مجلد الاسم السابق: يجب أن ينقلها التطبيق بنفسه
const oldData = path.join(base, 'old')
await fs.mkdir(oldData, { recursive: true })
await fs.writeFile(path.join(oldData, 'state.json'), JSON.stringify({ lastRoot: root }))

const packaged = process.env.MIQSAS_EXE
const launch = async () => {
  const app = await _electron.launch({
    executablePath: packaged ?? (await import('electron')).default,
    args: [...(packaged ? [] : ['.']), ...(WIN ? [] : ['--no-sandbox', '--force-device-scale-factor=1'])],
    env: { ...process.env, MIQSAS_USER_DATA: userData, MIQSAS_OLD_DATA: oldData, ...(FF && !packaged ? { MIQSAS_FFMPEG_DIR: FF } : {}) }
  })
  const page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  app.process().stderr?.on('data', (d) => process.env.VERBOSE && process.stderr.write(d))
  return { app, page }
}
const problems = []
let n = 0
const snap = (page, name) => page.screenshot({ path: path.join(shots, `${String(++n).padStart(2, '0')}-${name}.png`) })
const step = (t) => console.log(`✓ ${t}`)
const caption = (page) => page.locator('.stage .print .caption bdi')
const playing = (page) =>
  page.waitForFunction(() => {
    const v = document.querySelector('.stage video')
    return v && v.readyState >= 2 && v.videoWidth > 0
  }, null, { timeout: 60_000 })
/** لا شيء يخرج من النافذة أو يُقص، والتشغيل في منتصفها دون أن يزاحمه شيء */
const fits = async (page, app, label) => {
  // الحد الأدنى لا يتجاوز الشاشة، ثم نرفعه لنختبر ما يراه صاحب شاشة أصغر منه
  const [least, area] = await app.evaluate(({ BrowserWindow, screen }) => {
    const win = BrowserWindow.getAllWindows()[0]
    const least = win.getMinimumSize()
    const { width, height } = screen.getDisplayMatching(win.getBounds()).workAreaSize
    win.setMinimumSize(1, 1)
    return [least, [width, height]]
  })
  assert.deepEqual(least, [Math.min(1100, area[0]), Math.min(660, area[1])], 'الحد الأدنى للنافذة')
  for (const [w, h] of [[1097, 569], [960, 640], [1100, 660], [1070, 700], [1071, 700], [1180, 740], [1181, 800], [1360, 860], [1600, 950]]) {
    await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setSize(w, h), [w, h])
    await page.waitForFunction((w) => innerWidth === w, w)
    await page.waitForTimeout(250)
    const wrong = await page.evaluate(() => {
      const out = []
      const box = (el) => el.getBoundingClientRect()
      const name = (el) => el.getAttribute('aria-label') || el.innerText || el.className
      for (const el of document.querySelectorAll('.desk button, .desk input, .template, .select, .tag, .print, .tray, .volume, .saved, .titlebar nav')) {
        const r = box(el)
        if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`خارج: ${name(el)}`)
      }
      // أوراق الكومة المائلة تبرز عن زرها عمداً
      for (const b of document.querySelectorAll('.desk button:not(.pile)')) if (b.scrollWidth > b.clientWidth + 1) out.push(`مقصوص: ${name(b)}`)
      const row = [...document.querySelectorAll('.transport .template, .transport .select, .transport button.play, .transport button.ghost')].sort((a, b) => box(a).left - box(b).left)
      row.slice(1).forEach((el, i) => box(row[i]).right > box(el).left + 0.5 && out.push(`متداخل: ${name(row[i])} مع ${name(el)}`))
      const play = box(document.querySelector('.play'))
      if (Math.abs(play.left + play.width / 2 - innerWidth / 2) > 1) out.push('التشغيل ليس في المنتصف')
      const volume = box(document.querySelector('.volume'))
      const frame = box(document.querySelector('.frame'))
      if (Math.abs(volume.height - frame.height) > 1) out.push('شريط الصوت ليس بارتفاع الصورة')
      for (const t of document.querySelectorAll('.side .tray')) {
        const r = box(t)
        if (r.right > box(document.querySelector('.print')).left && r.left < volume.right) out.push(`يغطيه المقطع: ${t.innerText}`)
        if (r.bottom > box(document.querySelector('.transport')).top + 1) out.push(`ينزل على التحكم: ${t.innerText}`)
      }
      const over = (a, b) => a && b && box(a).left < box(b).right && box(b).left < box(a).right && box(a).bottom > box(b).top + 3 && box(b).bottom > box(a).top + 3
      const scene = document.querySelector('.scene')
      if (over(scene, document.querySelector('.playhead span'))) out.push('الوقت على سطر المشهد')
      if (over(scene, document.querySelector('.tag'))) out.push('سطر المشهد على خانة الاسم')
      return out
    })
    assert.deepEqual(wrong, [], `${label} ${w}×${h}`)
    if (w <= 1100) await snap(page, `${w}x${h}-${label}`)
  }
  await app.evaluate(({ BrowserWindow }, least) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setSize(1360, 860)
    win.setMinimumSize(...least)
  }, least)
  await page.waitForFunction(() => innerWidth === 1360)
}
const toast = (page, text) => page.locator('.toast', { hasText: text }).waitFor({ timeout: 60_000 })

let { app, page } = await launch()
try {
  await page.locator('.welcome-actions .primary').waitFor()
  await page.waitForTimeout(700)
  await snap(page, 'welcome-cut')
  await page.waitForTimeout(1500)
  await snap(page, 'welcome')
  await page.keyboard.press('Enter')

  // ——— القص ———
  await caption(page).filter({ hasText: '04.05.06.07' }).waitFor()
  await playing(page)
  assert.ok(await page.evaluate(() => document.querySelector('.stage video').currentTime < 5), 'يبدأ من أوله')
  await page.waitForFunction(() => document.querySelectorAll('.thumbs img').length === 18, null, { timeout: 60_000 })
  await page.waitForTimeout(600)
  await snap(page, 'review')
  const seekTo = async (t) => {
    await page.evaluate((x) => (document.querySelector('.stage video').currentTime = x), t)
    await page.waitForFunction((x) => Math.abs(document.querySelector('.stage video').currentTime - x) < 0.6 && !document.querySelector('.stage video').seeking, t)
  }
  await page.keyboard.press('Space')
  // «آخر 15/30/60» من نهاية المقطع (40 ث) مهما كان موضع المشاهدة، وما زاد على طوله يأخذه كله
  const edges = () => page.evaluate(() => [...document.querySelectorAll('.handle')].map((e) => Number(e.getAttribute('aria-valuenow'))))
  for (const [at, press, want] of [
    [10, () => page.keyboard.press('1'), [25, 40]],
    [35, () => page.getByRole('button', { name: 'آخر 30 ثانية' }).click(), [10, 40]],
    [20, () => page.getByRole('button', { name: 'آخر 60 ثانية' }).click(), [0, 40]]
  ]) {
    await seekTo(at)
    await press()
    await page.waitForFunction((t) => Math.abs(document.querySelector('.stage video').currentTime - t) < 0.3, want[0])
    assert.deepEqual(await edges(), want)
  }
  await page.keyboard.press('Space')
  await page.waitForFunction(() => document.querySelector('.stage video').currentTime > 0.5, null, { timeout: 10_000 })
  await page.keyboard.press('Space')
  step('آخر 15 و30 و60: من نهاية المقطع دائماً')

  // ——— شريط الصوت ولفة السرعة والتكبير ———
  await page.keyboard.press('2')
  assert.deepEqual(await edges(), [10, 40])
  assert.equal(await page.locator('.last .cut').count(), 2)
  await snap(page, 'last-30')
  await page.getByRole('button', { name: 'آخر 30 ثانية' }).click()
  assert.deepEqual(await edges(), [0, 40], 'الضغط على المختار يلغيه')
  assert.equal(await page.locator('.last .cut').count(), 0)
  const sound = () => page.evaluate(() => { const v = document.querySelector('.stage video'); return [v.volume.toFixed(2), v.muted] })
  const tape = await page.locator('.volume').boundingBox()
  const pull = async (from, to) => {
    await page.mouse.move(tape.x + 24, tape.y + tape.height * (1 - from))
    await page.mouse.down()
    await page.mouse.move(tape.x + 24, tape.y + tape.height * (1 - to), { steps: 6 })
    await page.mouse.up()
  }
  await pull(0.8, 0.4)
  assert.deepEqual(await sound(), ['0.40', false])
  await page.keyboard.press('m')
  assert.deepEqual(await sound(), ['0.40', true])
  await page.keyboard.press('m')
  await pull(0.4, -0.2)
  assert.deepEqual(await sound(), ['0.00', false])
  await page.keyboard.press('m')
  assert.deepEqual(await sound(), ['0.70', false], 'M يعيد الصوت بعد سحبه إلى الصفر')
  await pull(0.7, 1.2)
  assert.deepEqual(await sound(), ['1.00', false])
  await snap(page, 'volume-full')
  const rate = () => page.evaluate(() => document.querySelector('.stage video').playbackRate)
  for (const want of [1.5, 2, 4, 1]) {
    await page.locator('.roll').click()
    assert.equal(await rate(), want)
  }
  for (const [label, want] of [['4×', 4], ['1.5×', 1.5], ['2×', 2]]) {
    const b = await page.locator('.speed b', { hasText: label }).last().boundingBox()
    await page.mouse.click(b.x + b.width / 2, b.y + 8)
    assert.equal(await rate(), want)
  }
  await page.keyboard.press('x')
  await page.keyboard.press('x')
  assert.equal(await rate(), 1)
  const wide = () => page.locator('.print').evaluate((e) => e.offsetWidth)
  const small = await wide()
  await page.keyboard.press('f')
  assert.ok((await wide()) > small * 1.3, 'F يكبّر المقطع')
  await page.waitForTimeout(200)
  await snap(page, 'enlarged')
  await page.keyboard.press('Escape')
  assert.equal(await wide(), small)
  await page.getByRole('button', { name: 'تكبير المقطع' }).click()
  assert.ok((await wide()) > small * 1.3)
  await page.getByRole('button', { name: 'تصغير المقطع' }).click()
  await page.locator('.frame').dblclick()
  assert.ok((await wide()) > small * 1.3)
  await page.locator('.frame').dblclick()
  assert.equal(await wide(), small)
  await page.evaluate(() => document.querySelector('.stage video').pause())
  step('شريط الصوت ولفة السرعة وتكبير المقطع')
  await seekTo(13.5)
  await page.keyboard.press('i')
  await seekTo(28)
  await page.keyboard.press('o')
  await page.keyboard.press('Enter')
  await page.keyboard.type('كلتش: 1 ضد 4?')
  await page.waitForTimeout(700)
  await snap(page, 'selected')
  const before = { hash: await hash(A), stat: await fs.stat(A) }
  await page.keyboard.press('Enter')
  await page.waitForTimeout(260)
  await snap(page, 'cutting')
  await page.waitForTimeout(420)
  await snap(page, 'flying')
  await toast(page, 'حُفظ «كلتش 1 ضد 4»')
  const cutFile = path.join(root, 'Valorant', 'كلتش 1 ضد 4.mp4')
  const after = await fs.stat(cutFile)
  assert.equal(existsSync(A), false)
  assert.ok(Math.abs(after.mtimeMs - before.stat.mtimeMs) < 2, 'تاريخ التعديل')
  if (WIN) assert.ok(Math.abs(after.birthtimeMs - before.stat.birthtimeMs) < 2, `تاريخ الإنشاء ${after.birthtime} ≠ ${before.stat.birthtime}`)
  const length = Number(execFileSync(tool('ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', cutFile]))
  assert.ok(length > 15.5 && length < 16.6, `المدة ${length}`)
  assert.equal(existsSync(path.join(root, '_للحذف')), false, 'الأصل في السلة لا في «_للحذف»')
  step(`القص: ${length.toFixed(2)} ث، والأصل في سلة المحذوفات، والتواريخ محفوظة`)

  // ——— MKV بثلاثة مسارات ———
  await caption(page).filter({ hasText: 'Replay' }).waitFor()
  await playing(page)
  await page.locator('.select select').waitFor()
  assert.equal(await page.evaluate(() => document.querySelector('.stage video').audioTracks?.length), 3)
  await page.locator('.select select').selectOption('1')
  await page.waitForTimeout(900)
  assert.deepEqual(await page.evaluate(() => [...Array(3).keys()].map((i) => document.querySelector('.stage video').audioTracks[i].enabled)), [false, true, false])
  await snap(page, 'mkv-tracks')
  await fits(page, app, 'tracks')
  const bHash = await hash(B)
  await page.keyboard.press('Delete')
  await page.waitForTimeout(330)
  await snap(page, 'tearing')
  await toast(page, 'استُبعد')
  assert.equal(existsSync(B), false)
  assert.equal(existsSync(path.join(root, '_للحذف')), false)
  step('الاستبعاد: إلى سلة المحذوفات')

  // ——— التراجع مرتين ———
  await page.keyboard.press('Control+z')
  await toast(page, 'كما كان')
  assert.equal(await hash(B), bHash)
  await caption(page).filter({ hasText: 'Replay' }).waitFor()
  await page.keyboard.press('Control+z')
  await caption(page).filter({ hasText: '04.05.06.07' }).waitFor()
  assert.equal(await hash(A), before.hash)
  assert.equal(existsSync(cutFile), false)
  const restored = await fs.stat(A)
  assert.ok(Math.abs(restored.mtimeMs - before.stat.mtimeMs) < 2)
  if (WIN) assert.ok(Math.abs(restored.birthtimeMs - before.stat.birthtimeMs) < 2)
  assert.equal(await page.locator('#clip-name').inputValue(), 'كلتش 1 ضد 4')
  await page.waitForTimeout(700)
  await snap(page, 'undone')
  await fits(page, app, 'plain')
  step('التراجع: عاد الأصلان مطابقين بايتاً بايتاً ومعهما الاسم والمشهد')

  // ——— نعيد القرار ونكمل ———
  await playing(page)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await toast(page, 'حُفظ «كلتش 1 ضد 4»')
  await playing(page)
  await page.keyboard.press('k')
  await toast(page, 'كما هو')
  await page.keyboard.press('q')
  await page.waitForTimeout(500)
  await snap(page, 'queue')
  await page.keyboard.press('Escape')
  for (const [btn, name] of [['الإعدادات', 'settings'], ['اختصارات لوحة المفاتيح', 'keys']]) {
    await page.getByRole('button', { name: btn }).click()
    await page.waitForTimeout(500)
    await snap(page, name)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }

  // ——— إغلاق وفتح ———
  await app.close()
  ;({ app, page } = await launch())
  await page.locator('.welcome-actions .primary').click()
  await caption(page).filter({ hasText: '20.11.02.01' }).waitFor()
  assert.equal(await page.locator('.pile-art strong').innerText(), '1')
  step('إعادة الفتح: لا يظهر ما سبقت مراجعته')

  // ——— قائمتا المحفوظ والمستبعد ———
  await playing(page)
  await page.getByRole('button', { name: 'محفوظ' }).click()
  await page.locator('.row', { hasText: 'كلتش 1 ضد 4' }).waitFor()
  assert.equal(await page.locator('.drawer .row').count(), 2)
  await page.waitForTimeout(500)
  await snap(page, 'saved-list')
  await page.keyboard.press('Escape')
  const cHash = await hash(C)
  await page.keyboard.press('Delete')
  await toast(page, 'استُبعد')
  assert.equal(existsSync(C), false)
  await page.getByRole('button', { name: 'مستبعد' }).click()
  await page.locator('.row', { hasText: '20.11.02.01' }).waitFor()
  await page.waitForTimeout(500)
  await snap(page, 'discarded-list')
  await page.getByRole('button', { name: 'استرجاع' }).click()
  await caption(page).filter({ hasText: '20.11.02.01' }).waitFor()
  assert.equal(await hash(C), cHash)
  await page.locator('.drawer').waitFor({ state: 'detached' })
  step('قائمة المستبعدة: عاد المقطع مطابقاً')

  // ——— ترميز لا يشغّله Chromium ———
  await playing(page)
  await page.keyboard.press('Delete')
  await caption(page).filter({ hasText: 'ملف قديم' }).waitFor()
  await playing(page)
  assert.match(await page.evaluate(() => document.querySelector('.stage video').src), /^media:\/\/proxy/)
  step('AVI: يُعرض بنسخة معاينة')
  await page.keyboard.press('Delete')
  await page.locator('.finish h1', { hasText: 'راجعت كل المقاطع' }).waitFor({ timeout: 30_000 })
  await page.waitForTimeout(700)
  await snap(page, 'finish-scraps')
  await page.waitForTimeout(3000)
  await snap(page, 'finish')
  const files = (await fs.readdir(root, { recursive: true })).filter((f) => /\.\w{3}$/.test(f)).sort()
  assert.equal(files.length, 2, files.join())
  assert.ok(!(await fs.readdir(root, { recursive: true })).some((f) => /^~(miqsas|qasqasha)-/.test(path.basename(f))), 'لا مخلفات')
  step('النهاية: بقي المقطعان المحفوظان فقط دون مخلفات')
  assert.deepEqual(problems, [])
  step('لا أخطاء في الواجهة')
} catch (e) {
  await snap(page, 'FAILED').catch(() => {})
  console.error(problems.join('\n'))
  console.error(await fs.readdir(root, { recursive: true }))
  throw e
} finally {
  await app.close().catch(() => {})
  await fs.rm(base, { recursive: true, force: true, maxRetries: 5 }).catch(() => {})
}
