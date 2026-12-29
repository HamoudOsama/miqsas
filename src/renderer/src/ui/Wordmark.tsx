import { motion, useReducedMotion } from 'motion/react'
import { WORD_H, WORD_PATH, WORD_W } from '../lib/wordmark'
import { ShearsArt } from './Shears'

/** بكسل خط ليالي بوحدات المسار */
const U = 26
const PAD = U * 3
const VIEW = `${-PAD} ${-PAD} ${WORD_W + PAD * 2} ${WORD_H + PAD * 2}`
const y0 = U * 39
const y1 = U * 19
const STEPS = 20
const run = (WORD_W + PAD * 2) / STEPS
const stairs = (dy: number) =>
  Array.from({ length: STEPS }, (_, i) => `V${y0 - i * U + dy}H${-PAD + (i + 1) * run}`).join('')
const TOP = `M${-PAD} ${-PAD * 3}${stairs(0)}V${-PAD * 3}Z`
const BOTTOM = `M${-PAD} ${WORD_H + PAD}${stairs(-4)}V${WORD_H + PAD}Z`
const SHIFT = U

/** الكلمة دون قص، للمقاسات الصغيرة حيث يبدو القص شطباً */
export function PlainWordmark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${WORD_W} ${WORD_H}`} role="img" aria-label="مقصاص">
      <path d={WORD_PATH} fill="var(--paper)" stroke="var(--paper)" strokeWidth="4" />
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
    <svg className={className} viewBox={VIEW} role="img" aria-label="مقصاص" overflow="visible">
      <defs>
        <clipPath id="wm-top"><path d={TOP} /></clipPath>
        <clipPath id="wm-bottom"><path d={BOTTOM} /></clipPath>
      </defs>
      <motion.g {...slide(SHIFT, -U)}>
        <g clipPath="url(#wm-top)"><path d={WORD_PATH} fill="var(--paper)" stroke="var(--paper)" strokeWidth="4" /></g>
      </motion.g>
      <motion.g {...slide(-SHIFT, U)}>
        <g clipPath="url(#wm-bottom)"><path d={WORD_PATH} fill="var(--tape)" stroke="var(--tape)" strokeWidth="4" /></g>
      </motion.g>
      {!still && (
        <motion.g
          initial={{ x: -PAD - 420, y: y0 + 20, opacity: 1 }}
          animate={{ x: WORD_W + 500, y: y1 - 60, opacity: [1, 1, 1, 0] }}
          transition={{ duration: 0.85, delay: 0.25, ease: [0.5, 0, 0.4, 1], opacity: { duration: 0.95, delay: 0.25, times: [0, 0.7, 0.9, 1] } }}
        >
          <g className="snipping" transform={`translate(${-U * 28} ${-U * 14}) scale(${U * 2.5})`} shapeRendering="crispEdges"><ShearsArt to="right" /></g>
        </motion.g>
      )}
    </svg>
  )
}
