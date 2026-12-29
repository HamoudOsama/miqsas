import { motion, useReducedMotion } from 'motion/react'
import { WORD_H, WORD_PATH, WORD_W } from '../lib/wordmark'

const PAD = 60
const VIEW = `${-PAD} ${-PAD} ${WORD_W + PAD * 2} ${WORD_H + PAD * 2}`
// خط القص المائل: يعبر الكلمة من أسفل اليسار إلى أعلى اليمين
const y0 = WORD_H * 0.8
const y1 = WORD_H * 0.36
const TOP = `M${-PAD} ${-PAD}H${WORD_W + PAD}V${y1}L${-PAD} ${y0}Z`
// تداخل بسيط يخفي خط الالتقاء قبل أن يمر المقص
const BOTTOM = `M${-PAD} ${WORD_H + PAD}H${WORD_W + PAD}V${y1 - 5}L${-PAD} ${y0 - 5}Z`
const ANGLE = (Math.atan2(y1 - y0, WORD_W + PAD * 2) * 180) / Math.PI
const SHIFT = 32

/** الكلمة دون قص، للمقاسات الصغيرة حيث يبدو القص شطباً */
export function PlainWordmark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${WORD_W} ${WORD_H}`} role="img" aria-label="قصقصها">
      <path d={WORD_PATH} fill="var(--paper)" />
    </svg>
  )
}

export function Wordmark({ animated = false, className }: { animated?: boolean; className?: string }) {
  const still = useReducedMotion() || !animated
  const slide = (dx: number, dy: number) => ({
    initial: still ? false : { x: 0, y: 0 },
    animate: { x: dx, y: dy },
    transition: { delay: 1.0, type: 'spring' as const, stiffness: 420, damping: 17 }
  })
  return (
    <svg className={className} viewBox={VIEW} role="img" aria-label="قصقصها" overflow="visible">
      <defs>
        <clipPath id="wm-top"><path d={TOP} /></clipPath>
        <clipPath id="wm-bottom"><path d={BOTTOM} /></clipPath>
      </defs>
      <motion.g {...slide(SHIFT, -14)}>
        <g clipPath="url(#wm-top)"><path d={WORD_PATH} fill="var(--paper)" /></g>
      </motion.g>
      <motion.g {...slide(-SHIFT, 22)}>
        <g clipPath="url(#wm-bottom)"><path d={WORD_PATH} fill="var(--paper)" /></g>
      </motion.g>
      {!still && (
        <motion.g
          initial={{ x: -PAD - 420, y: y0 + 20, opacity: 1 }}
          animate={{ x: WORD_W + 500, y: y1 - 60, opacity: [1, 1, 1, 0] }}
          transition={{ duration: 0.85, delay: 0.25, ease: [0.5, 0, 0.4, 1], opacity: { duration: 0.95, delay: 0.25, times: [0, 0.7, 0.9, 1] } }}
        >
          <g transform={`rotate(${ANGLE})`}><BigScissors /></g>
        </motion.g>
      )}
    </svg>
  )
}

/** مقص بشفرتين تنفتحان وتنغلقان، ورأسه عند (0،0) */
function BigScissors() {
  const chop = (sign: number) => ({
    animate: { rotate: [sign * 24, sign * 7, sign * 24, sign * 7, sign * 24, sign * 5] },
    transition: { duration: 0.85, delay: 0.25 },
    style: { transformBox: 'view-box' as const, originX: '0px', originY: '0px' }
  })
  return (
    <g transform="scale(1.25)">
      <motion.g {...chop(1)}>
        <path d="M-190 -66 -165 -92 190 -10 236 6 0 26Z" fill="var(--orange-light)" />
        <circle cx="-222" cy="-100" r="56" fill="none" stroke="var(--orange-light)" strokeWidth="30" />
      </motion.g>
      <motion.g {...chop(-1)}>
        <path d="M-190 66 -165 92 190 10 236 -6 0 -26Z" fill="var(--orange)" />
        <circle cx="-222" cy="100" r="56" fill="none" stroke="var(--orange)" strokeWidth="30" />
      </motion.g>
      <circle r="11" fill="var(--paper)" />
    </g>
  )
}
