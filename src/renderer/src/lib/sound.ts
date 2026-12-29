/** أصوات ورق ومقص مولّدة في اللحظة، دون ملفات صوتية */
let ctx: AudioContext | null = null
let enabled = true

export const setSounds = (on: boolean): void => {
  enabled = on
}

function burst(at: number, length: number, freq: number, q: number, gain: number, sweep = 1): void {
  const ac = ctx!
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * length), ac.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2
  const src = ac.createBufferSource()
  src.buffer = buf
  const filter = ac.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(freq, at)
  filter.frequency.exponentialRampToValueAtTime(freq * sweep, at + length)
  const g = ac.createGain()
  g.gain.value = gain
  src.connect(filter).connect(g).connect(ac.destination)
  src.start(at)
}

function play(fn: (now: number) => void): void {
  if (!enabled) return
  ctx ??= new AudioContext()
  void ctx.resume()
  fn(ctx.currentTime + 0.01)
}

export const sound = {
  snip: () =>
    play((t) => {
      burst(t, 0.05, 5200, 3, 0.22)
      burst(t + 0.07, 0.09, 3400, 2, 0.3, 1.8)
    }),
  tick: () => play((t) => burst(t, 0.03, 4200, 4, 0.12)),
  tear: () =>
    play((t) => {
      for (let i = 0; i < 7; i++) burst(t + i * 0.028, 0.06, 1800 + i * 350, 1.2, 0.13)
    }),
  slide: () => play((t) => burst(t, 0.22, 900, 0.8, 0.1, 2.4))
}
