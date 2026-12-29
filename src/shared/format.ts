export function timecode(seconds: number, tenths = false): string {
  const total = Math.max(0, tenths ? Math.floor(seconds * 10 + 1e-6) / 10 : Math.floor(seconds + 1e-6))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = Math.floor(total % 60)
  const head = h > 0 ? `${h}:${String(m).padStart(2, '0')}` : String(m)
  const base = `${head}:${String(s).padStart(2, '0')}`
  return tenths ? `${base}.${Math.floor((total * 10 + 1e-6) % 10)}` : base
}

export function bytes(n: number): { value: string; unit: string } {
  const abs = Math.max(0, n)
  const units = ['بايت', 'ك.ب', 'م.ب', 'ج.ب', 'ت.ب']
  let i = 0
  let v = abs
  while (v >= 1000 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return { value: v >= 100 || i < 2 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, ''), unit: units[i] }
}

/** العدد والمعدود لكلمة «مقطع»، بحسب موقعها: مبتدأ، أو مفعول به، أو مجرورة */
export function clipCount(n: number, role: 'subject' | 'object' | 'genitive' = 'subject'): string {
  if (n === 0) return 'لا مقاطع'
  if (n === 1) return role === 'object' ? 'مقطعاً واحداً' : 'مقطع واحد'
  if (n === 2) return role === 'subject' ? 'مقطعان' : 'مقطعين'
  const r = n % 100
  if (r >= 3 && r <= 10) return `${n} مقاطع`
  if (r >= 11) return `${n} مقطعاً`
  return `${n} مقطع`
}

/** «بنحو ثانيتين»، لتأتي بعد فعل مثل «يبدأ قبله» */
export function byAbout(seconds: number): string {
  const n = Math.round(seconds)
  if (n < 1) return 'بأقل من ثانية'
  if (n === 1) return 'بنحو ثانية'
  if (n === 2) return 'بنحو ثانيتين'
  const r = n % 100
  return `بنحو ${n} ${r >= 3 && r <= 10 ? 'ثوانٍ' : 'ثانية'}`
}
