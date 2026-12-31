/*
 * مشاهد القص. كلها نسخ مؤقتة تطير فوق الواجهة، فلا تؤخر العمل على المقطع التالي.
 */
const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

function layer(): HTMLElement {
  let el = document.getElementById('fx')
  if (!el) {
    el = document.createElement('div')
    el.id = 'fx'
    el.setAttribute('aria-hidden', 'true')
    document.body.append(el)
  }
  return el
}

function holder(rect: DOMRect): { outer: HTMLElement; inner: HTMLElement } {
  const outer = document.createElement('div')
  outer.className = 'fx-item'
  outer.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`
  const inner = document.createElement('div')
  inner.className = 'fx-inner'
  outer.append(inner)
  layer().append(outer)
  return { outer, inner }
}

const done = (a: Animation, el: HTMLElement): void => {
  a.finished.then(
    () => el.remove(),
    () => el.remove()
  )
}

export function bump(target: Element | null, delay = 0): void {
  target?.animate(
    [
      { transform: 'none' },
      { transform: 'translateY(5px) scale(1.07, .92)', offset: 0.3 },
      { transform: 'translateY(-3px) scale(.97, 1.04)', offset: 0.62 },
      { transform: 'none' }
    ],
    { duration: 380, delay, easing: 'ease-out' }
  )
}

/** قصاصة تسقط من شريط الصوت كلما قصر */
export function crumb(box: HTMLElement, from: number): void {
  if (reduced()) return
  const el = document.createElement('i')
  el.className = 'crumb'
  el.style.top = `${from * 100}%`
  box.append(el)
  done(
    el.animate([{}, { transform: 'translate(44px,90px) rotate(100deg)', opacity: 0 }], { duration: 600, easing: 'steps(10)' }),
    el
  )
}

/** الطرفان المقصوصان يسقطان، والمشهد يرتفع حاملاً اسمه إلى المجلد */
export function snipStrip(strip: HTMLElement, from: number, to: number, name: string, folder: Element | null): void {
  if (reduced()) return
  const rect = strip.getBoundingClientRect()
  const left = Math.max(0, from) * rect.width
  const right = Math.min(1, to) * rect.width
  const pieces = [
    { a: 0, b: left, kind: 'off', dir: -1 },
    { a: right, b: rect.width, kind: 'off', dir: 1 },
    { a: left, b: right, kind: 'keep', dir: 0 }
  ]
  for (const p of pieces) {
    if (p.b - p.a < 2) continue
    const box = new DOMRect(rect.left + p.a, rect.top, p.b - p.a, rect.height)
    const { outer, inner } = holder(box)
    inner.classList.add('fx-strip')
    const clone = strip.cloneNode(true) as HTMLElement
    clone.removeAttribute('id')
    clone.style.cssText = `position:absolute;top:0;left:${-p.a}px;width:${rect.width}px;height:${rect.height}px;margin:0`
    inner.append(clone)

    if (p.kind === 'off') {
      const spin = p.dir * (10 + Math.random() * 14)
      outer.animate([{ transform: 'none' }, { transform: `translateX(${p.dir * 46}px)` }], {
        duration: 800,
        easing: 'ease-out',
        fill: 'forwards'
      })
      done(
        inner.animate(
          [
            { transform: 'none' },
            { transform: `translateY(-10px) rotate(${p.dir * 1.5}deg)`, offset: 0.16, easing: 'cubic-bezier(.5,0,.9,.6)' },
            { transform: `translateY(${innerHeight - rect.top + 80}px) rotate(${spin}deg)` }
          ],
          { duration: 800, fill: 'forwards' }
        ),
        outer
      )
      continue
    }

    const tag = document.createElement('div')
    tag.className = 'fx-tag'
    tag.textContent = name
    inner.append(tag)
    tag.animate(
      [
        { transform: 'translate(-50%,-50%) rotate(-14deg) scale(1.8)', opacity: 0 },
        { transform: 'translate(-50%,-50%) rotate(-3deg) scale(1)', opacity: 1 }
      ],
      { duration: 210, delay: 90, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'both' }
    )
    const f = folder?.getBoundingClientRect() ?? new DOMRect(40, 200, 80, 60)
    const dx = f.left + f.width / 2 - (box.left + box.width / 2)
    const dy = f.top + f.height / 2 - (box.top + box.height / 2)
    const scale = Math.min(0.5, 70 / box.width)
    // الأفقي والرأسي على عنصرين مختلفين فينتج قوس بدل خط مستقيم
    const timing = { duration: 620, delay: 380, fill: 'forwards' as const }
    outer.animate([{ transform: 'none' }, { transform: `translateX(${dx}px)` }], {
      ...timing,
      easing: 'cubic-bezier(.45,0,.75,.75)'
    })
    inner.animate([{ transform: 'none' }, { transform: 'translateY(-14px)' }], {
      duration: 380,
      easing: 'cubic-bezier(.2,1.4,.4,1)',
      fill: 'forwards'
    })
    done(
      inner.animate(
        [
          { transform: 'translateY(-14px)' },
          { transform: `translateY(${dy}px) scale(${scale}) rotate(-12deg)`, opacity: 1, offset: 0.92 },
          { transform: `translateY(${dy + 10}px) scale(${scale * 0.6}) rotate(-12deg)`, opacity: 0 }
        ],
        { ...timing, easing: 'cubic-bezier(.3,.1,.3,1)' }
      ),
      outer
    )
    bump(folder, 950)
  }
}

function snapshot(print: HTMLElement, video: HTMLVideoElement | null): HTMLElement {
  const el = document.createElement('div')
  el.className = 'print fx-print'
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = Math.round((640 * (video?.videoHeight || 9)) / (video?.videoWidth || 16))
  if (video?.videoWidth) canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
  el.append(canvas)
  const caption = print.querySelector('.caption')
  if (caption) el.append(caption.cloneNode(true))
  return el
}

type Exit = 'tear' | 'folder' | 'pile'

/** خروج الصورة من اللوح: تُقص نصفين إلى السلة، أو تنزلق إلى المجلد، أو تعود أسفل الكومة */
export function sendPrint(
  print: HTMLElement,
  video: HTMLVideoElement | null,
  target: Element | null,
  mode: Exit
): void {
  if (reduced()) return
  const rect = print.getBoundingClientRect()
  const t = target?.getBoundingClientRect() ?? new DOMRect(60, innerHeight / 2, 60, 60)
  const dx = t.left + t.width / 2 - (rect.left + rect.width / 2)
  const dy = t.top + t.height / 2 - (rect.top + rect.height / 2)
  const halves = mode === 'tear' ? ['polygon(0 0,62% 0,38% 100%,0 100%)', 'polygon(62% 0,100% 0,100% 100%,38% 100%)'] : ['none']
  halves.forEach((clip, i) => {
    const { outer, inner } = holder(rect)
    const shot = snapshot(print, video)
    shot.style.clipPath = clip
    inner.append(shot)
    const side = i === 0 ? -1 : 1
    const duration = mode === 'tear' ? 640 : 460
    const delay = mode === 'tear' ? 130 + i * 60 : 0
    if (mode === 'tear') {
      shot.animate([{ transform: 'none' }, { transform: `translate(${side * 14}px,${side * 8}px) rotate(${side * 3}deg)` }], {
        duration: 150,
        easing: 'cubic-bezier(.2,1.6,.4,1)',
        fill: 'forwards'
      })
    }
    outer.animate([{ transform: 'none' }, { transform: `translateX(${dx}px)` }], {
      duration,
      delay,
      easing: 'cubic-bezier(.4,0,.7,.8)',
      fill: 'forwards'
    })
    done(
      inner.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translateY(${Math.min(0, dy) - 60}px) scale(.45) rotate(${side * 24}deg)`, opacity: 1, offset: 0.55, easing: 'ease-in' },
          { transform: `translateY(${dy}px) scale(.07) rotate(${side * 70}deg)`, opacity: mode === 'pile' ? 0 : 1 }
        ],
        { duration, delay, fill: 'forwards', easing: 'ease-out' }
      ),
      outer
    )
  })
  bump(target, mode === 'tear' ? 760 : 430)
}
