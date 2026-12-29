import { describe, expect, it } from 'vitest'
import { cleanName, numbered } from '../../src/shared/names'
import { byAbout, bytes, clipCount, timecode } from '../../src/shared/format'

describe('cleanName', () => {
  it.each([
    ['  هدف   خرافي ', 'هدف خرافي'],
    ['ايس: 1v5 / كلتش؟', 'ايس 1v5 كلتش؟'],
    ['a<b>c"d|e*f?', 'a b c d e f'],
    ['نهاية...', 'نهاية'],
    ['CON', '_CON'],
    ['nul.mp4', '_nul.mp4'],
    ['com1', '_com1'],
    ['console', 'console'],
    ['\u200fهدف\u202e', 'هدف'],
    ['???', ''],
    [' . . ', ''],
    ['قنبلة 💣', 'قنبلة 💣']
  ])('%j → %j', (input, out) => expect(cleanName(input)).toBe(out))

  it('يقص الأسماء الطويلة دون كسر الرموز', () => {
    const name = cleanName('👨‍👩‍👧'.repeat(60))
    expect(name.length).toBeLessThanOrEqual(120)
    expect(name.endsWith('👧')).toBe(true)
  })
  it('يرقم المكرر', () => expect([1, 2, 3].map((i) => numbered('هدف', i))).toEqual(['هدف', 'هدف (2)', 'هدف (3)']))
})

describe('format', () => {
  it('timecode', () => {
    expect(timecode(65)).toBe('1:05')
    expect(timecode(59.96, true)).toBe('0:59.9')
    expect(timecode(3725)).toBe('1:02:05')
    expect(timecode(0.3, true)).toBe('0:00.3')
  })
  it('bytes', () => {
    expect(bytes(1.5 * 1024 ** 3)).toEqual({ value: '1.5', unit: 'ج.ب' })
    expect(bytes(400 * 1024 ** 2)).toEqual({ value: '400', unit: 'م.ب' })
  })
  it('clipCount', () => {
    expect([1, 2, 3, 11, 100, 103].map((n) => clipCount(n))).toEqual([
      'مقطع واحد', 'مقطعان', '3 مقاطع', '11 مقطعاً', '100 مقطع', '103 مقاطع'
    ])
  })
  it('الإعراب', () => {
    expect(clipCount(2, 'object')).toBe('مقطعين')
    expect(clipCount(1, 'object')).toBe('مقطعاً واحداً')
    expect([0.4, 1, 2, 5, 12].map(byAbout)).toEqual([
      'بأقل من ثانية', 'بنحو ثانية', 'بنحو ثانيتين', 'بنحو 5 ثوانٍ', 'بنحو 12 ثانية'
    ])
  })
})
