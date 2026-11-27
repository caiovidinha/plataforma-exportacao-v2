/**
 * Sintetiza a trilha e os efeitos sonoros do vídeo (nada de amostras de terceiros: tudo é gerado aqui, sem licença).
 *   node scripts/sound.mjs            → public/audio/music.wav e public/audio/sfx/*.wav
 * Determinístico: a mesma execução gera sempre os mesmos arquivos.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const SR = 44100
const out = path.resolve(import.meta.dirname, '../public/audio')
mkdirSync(path.join(out, 'sfx'), { recursive: true })

// ------------------------------------------------------------------ utilidades
function rng(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const stereo = (seconds) => ({ L: new Float32Array(Math.ceil(seconds * SR)), R: new Float32Array(Math.ceil(seconds * SR)) })
const TAU = Math.PI * 2
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)

/** Adiciona um sinal mono com panorâmica (-1 esquerda … 1 direita). */
function addMono(dst, mono, offset = 0, gain = 1, pan = 0) {
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2
  const start = Math.round(offset * SR)
  for (let i = 0; i < mono.length; i++) {
    const j = start + i
    if (j < 0 || j >= dst.L.length) continue
    dst.L[j] += mono[i] * gain * gl
    dst.R[j] += mono[i] * gain * gr
  }
}

/** Filtro biquad (RBJ). `freq` pode ser função do tempo (s) para varreduras. */
function biquad(x, type, freq, q = 0.707) {
  const y = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0
  const coef = (f) => {
    const w = (TAU * Math.min(f, SR * 0.45)) / SR
    const cos = Math.cos(w)
    const alpha = Math.sin(w) / (2 * q)
    const a0 = 1 + alpha
    if (type === 'lp') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
    else if (type === 'hp') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
    else [b0, b1, b2] = [alpha, 0, -alpha]
    b0 /= a0, b1 /= a0, b2 /= a0
    a1 = (-2 * cos) / a0
    a2 = (1 - alpha) / a0
  }
  const dynamic = typeof freq === 'function'
  if (!dynamic) coef(freq)
  for (let i = 0; i < x.length; i++) {
    if (dynamic && i % 32 === 0) coef(freq(i / SR))
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1, x1 = x[i], y2 = y1, y1 = v
    y[i] = v
  }
  return y
}

/** Reverberação estilo Freeverb (8 pentes + 4 passa-tudo por canal). */
function reverb(dst, { room = 0.84, damp = 0.25, wet = 0.3 } = {}) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]
  const alls = [556, 441, 341, 225]
  for (const [ch, spread] of [['L', 0], ['R', 23]]) {
    const x = dst[ch]
    const acc = new Float32Array(x.length)
    for (const c of combs) {
      const buf = new Float32Array(c + spread)
      let idx = 0, store = 0
      for (let i = 0; i < x.length; i++) {
        const o = buf[idx]
        store = o * (1 - damp) + store * damp
        buf[idx] = x[i] * 0.015 + store * room
        acc[i] += o
        idx = (idx + 1) % buf.length
      }
    }
    for (const a of alls) {
      const buf = new Float32Array(a + spread)
      let idx = 0
      for (let i = 0; i < acc.length; i++) {
        const b = buf[idx]
        buf[idx] = acc[i] + b * 0.5
        acc[i] = b - acc[i]
        idx = (idx + 1) % buf.length
      }
    }
    for (let i = 0; i < x.length; i++) x[i] = x[i] * (1 - wet * 0.5) + acc[i] * wet
  }
}

/** Eco estéreo (delay com realimentação), cruzando os canais. */
function pingPong(dst, seconds, feedback = 0.35, mix = 0.3) {
  const n = Math.round(seconds * SR)
  const eL = new Float32Array(dst.L.length), eR = new Float32Array(dst.R.length)
  for (let i = n; i < eL.length; i++) {
    // o eco sai à esquerda, volta à direita, e assim por diante
    eL[i] = (dst.L[i - n] + dst.R[i - n]) * 0.5 + eR[i - n] * feedback
    eR[i] = eL[i - n] * feedback
  }
  for (let i = 0; i < eL.length; i++) {
    dst.L[i] += eL[i] * mix
    dst.R[i] += eR[i] * mix
  }
}

function normalize(dst, peak = 0.89) {
  let m = 1e-9
  for (const ch of ['L', 'R']) for (const v of dst[ch]) m = Math.max(m, Math.abs(v))
  for (const ch of ['L', 'R']) for (let i = 0; i < dst[ch].length; i++) dst[ch][i] = Math.tanh((dst[ch][i] / m) * 1.1) / Math.tanh(1.1) * peak
}

function fadeEdges(dst, inS = 0.002, outS = 0.02) {
  const n = dst.L.length, a = Math.round(inS * SR), b = Math.round(outS * SR)
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, i / Math.max(1, a), (n - 1 - i) / Math.max(1, b))
    dst.L[i] *= g
    dst.R[i] *= g
  }
}

function writeWav(file, dst) {
  const n = dst.L.length
  const data = Buffer.alloc(44 + n * 4)
  data.write('RIFF', 0); data.writeUInt32LE(36 + n * 4, 4); data.write('WAVE', 8)
  data.write('fmt ', 12); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22)
  data.writeUInt32LE(SR, 24); data.writeUInt32LE(SR * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34)
  data.write('data', 36); data.writeUInt32LE(n * 4, 40)
  for (let i = 0; i < n; i++) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, dst.L[i])) * 32767), 44 + i * 4)
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, dst.R[i])) * 32767), 46 + i * 4)
  }
  writeFileSync(file, data)
}

const noise = (seconds, rand) => Float32Array.from({ length: Math.ceil(seconds * SR) }, () => rand() * 2 - 1)
/** Gera um sinal mono amostra a amostra: fn(t em segundos) */
const tone = (seconds, fn) => Float32Array.from({ length: Math.ceil(seconds * SR) }, (_, i) => fn(i / SR))
const env = (t, attack, tau) => (t < attack ? t / attack : Math.exp(-(t - attack) / tau))

/** Sino FM (portadora f, moduladora f·ratio) com índice decaindo. */
const bell = (f, seconds, { ratio = 3.5, index = 2.2, tau = 0.9, idxTau = 0.25 } = {}) =>
  tone(seconds, (t) => env(t, 0.003, tau) * Math.sin(TAU * f * t + index * Math.exp(-t / idxTau) * Math.sin(TAU * f * ratio * t)))

// ------------------------------------------------------------------ efeitos
const rand = rng(7)
const sfx = {}

/** clique de mouse: estalo + corpo, e o "solta" uns 70 ms depois, mais fraco */
sfx.click = () => {
  const d = stereo(0.16)
  const one = (gain) => {
    const snap = biquad(noise(0.01, rand).map((v, i) => v * Math.exp(-i / SR / 0.0009)), 'bp', 4200, 1.2)
    const body = tone(0.04, (t) => (Math.sin(TAU * 2300 * t) * 0.55 * Math.exp(-t / 0.005) + Math.sin(TAU * 980 * t) * 0.4 * Math.exp(-t / 0.011) + Math.sin(TAU * 160 * t) * 0.35 * Math.exp(-t / 0.012)))
    const m = new Float32Array(body.length)
    for (let i = 0; i < m.length; i++) m[i] = (body[i] + (snap[i] ?? 0) * 1.6) * gain
    return m
  }
  addMono(d, one(1), 0, 1, 0.05)
  addMono(d, one(0.45), 0.07, 1, 0.05)
  normalize(d, 0.9)
  fadeEdges(d)
  return d
}

/** destaque: "bloop" curto subindo */
sfx.pop = () => {
  const d = stereo(0.3)
  let ph = 0
  addMono(d, tone(0.25, (t) => {
    const f = 540 + 360 * Math.min(1, t / 0.045)
    ph += (TAU * f) / SR
    return env(t, 0.003, 0.055) * (Math.sin(ph) + 0.18 * Math.sin(2 * ph))
  }))
  reverb(d, { wet: 0.18, room: 0.7 })
  normalize(d, 0.85)
  fadeEdges(d, 0.001, 0.05)
  return d
}

/** rolagem: sopro curto filtrado subindo, da esquerda para a direita */
sfx.swish = () => {
  const d = stereo(0.5)
  const len = 0.45
  const n = biquad(noise(len, rand), 'bp', (t) => 600 * (2600 / 600) ** (t / len), 0.9)
  const shaped = n.map((v, i) => v * Math.sin(Math.PI * Math.min(1, i / SR / len)) ** 1.6)
  for (let i = 0; i < shaped.length; i++) {
    const p = i / shaped.length
    d.L[i] += shaped[i] * (1 - p * 0.7)
    d.R[i] += shaped[i] * (0.3 + p * 0.7)
  }
  normalize(d, 0.8)
  fadeEdges(d, 0.005, 0.05)
  return d
}

/** digitação: teclas com intervalos e forças variadas */
sfx.typing = () => {
  const d = stereo(1.05)
  let t = 0.02
  for (let k = 0; k < 11 && t < 0.95; k++) {
    const vel = 0.55 + rand() * 0.45
    const space = k === 5
    const click = biquad(noise(0.012, rand).map((v, i) => v * Math.exp(-i / SR / 0.0015)), 'bp', space ? 1800 : 2600 + rand() * 1400, 1.4)
    const body = tone(0.03, (x) => Math.sin(TAU * (space ? 180 : 320 + rand() * 160) * x) * Math.exp(-x / 0.008) * 0.6)
    const m = new Float32Array(body.length)
    for (let i = 0; i < m.length; i++) m[i] = (body[i] + (click[i] ?? 0) * 1.4) * vel
    addMono(d, m, t, 1, (rand() - 0.5) * 0.4)
    t += 0.065 + rand() * 0.06
  }
  reverb(d, { wet: 0.1, room: 0.6 })
  normalize(d, 0.8)
  fadeEdges(d)
  return d
}

/** transição entre cenas: sopro largo com pico ~0,25 s (a troca de cena acontece aí) */
sfx.whoosh = () => {
  const d = stereo(0.85)
  const len = 0.75
  const peak = 0.26
  const f = (t) => (t < peak ? 300 * (1800 / 300) ** (t / peak) : 1800 * (450 / 1800) ** ((t - peak) / (len - peak)))
  const a = biquad(noise(len, rand), 'bp', f, 0.7)
  const b = biquad(noise(len, rand), 'lp', (t) => f(t) * 0.8, 0.7)
  for (let i = 0; i < a.length; i++) {
    const t = i / SR
    const e = t < peak ? (t / peak) ** 2 : Math.exp(-(t - peak) / 0.13)
    const p = t / len
    const v = (a[i] + b[i] * 0.6) * e
    d.L[i] += v * (0.35 + p * 0.65)
    d.R[i] += v * (1 - p * 0.65)
  }
  reverb(d, { wet: 0.2, room: 0.75 })
  normalize(d, 0.8)
  fadeEdges(d, 0.01, 0.06)
  return d
}

/** abertura: brilho subindo (acorde de Ré maior no agudo) sobre um sopro que abre */
sfx.rise = () => {
  const d = stereo(2.4)
  const notes = [74, 78, 81, 86, 88] // D5 F#5 A5 D6 E6
  notes.forEach((m, k) => {
    const f = hz(m)
    addMono(d, tone(2.3, (t) => {
      const a = Math.min(1, Math.max(0, (t - k * 0.12) / 0.9)) * Math.exp(-Math.max(0, t - 1.3) / 0.45)
      return a * Math.sin(TAU * f * t + 0.004 * Math.sin(TAU * 5.5 * t) * f / 5.5) * (1 + 0.25 * Math.sin(TAU * (6 + k) * t)) * 0.16
    }), 0, 1, (k - 2) * 0.3)
  })
  const air = biquad(noise(2.3, rand), 'lp', (t) => 400 * (7000 / 400) ** Math.min(1, t / 1.3), 0.8)
  addMono(d, air.map((v, i) => v * Math.min(1, i / SR / 1.3) ** 2 * Math.exp(-Math.max(0, i / SR - 1.3) / 0.3) * 0.25))
  reverb(d, { wet: 0.4, room: 0.88 })
  normalize(d, 0.85)
  fadeEdges(d, 0.01, 0.2)
  return d
}

/** encerramento: arpejo de sino (Ré maior) */
sfx.chime = () => {
  const d = stereo(3.1)
  ;[74, 78, 81, 86].forEach((m, k) => addMono(d, bell(hz(m), 2.6, { tau: 1.1 }), k * 0.11, 0.6, (k - 1.5) * 0.35))
  reverb(d, { wet: 0.4, room: 0.88 })
  normalize(d, 0.85)
  fadeEdges(d, 0.002, 0.3)
  return d
}

/** cartão entrando: toque de madeira suave */
sfx.tick = () => {
  const d = stereo(0.18)
  addMono(d, tone(0.12, (t) => Math.sin(TAU * 1450 * t) * Math.exp(-t / 0.012) + 0.5 * Math.sin(TAU * 720 * t) * Math.exp(-t / 0.025)))
  reverb(d, { wet: 0.15, room: 0.6 })
  normalize(d, 0.8)
  fadeEdges(d, 0.0005, 0.03)
  return d
}

/** etapas do caminho: notas subindo na escala (pentatônica de Ré), a última resolve na tônica */
;[74, 76, 78, 81, 86].forEach((m, k) => {
  sfx[`note${k + 1}`] = () => {
    const d = stereo(k === 4 ? 2.1 : 1.6)
    addMono(d, bell(hz(m), k === 4 ? 2 : 1.5, { ratio: 1, index: 1.6, tau: k === 4 ? 0.7 : 0.45, idxTau: 0.08 }), 0, 0.8, (k - 2) * 0.25)
    addMono(d, bell(hz(m) * 2, 0.6, { ratio: 3, index: 0.8, tau: 0.12 }), 0, 0.15, (k - 2) * 0.25)
    reverb(d, { wet: 0.3, room: 0.82 })
    normalize(d, 0.85)
    fadeEdges(d, 0.001, 0.2)
    return d
  }
})

for (const [name, make] of Object.entries(sfx)) {
  writeWav(path.join(out, 'sfx', `${name}.wav`), make())
}
console.log(`[sound] ${Object.keys(sfx).length} efeitos em public/audio/sfx`)

// ------------------------------------------------------------------ música
/**
 * Trilha calma e otimista em Ré maior, 92 bpm: pad quente, arpejo dedilhado com eco, baixo e percussão leve.
 * Entradas em camadas (pad → arpejo → percussão) para acompanhar o vídeo de ~1:30–1:50.
 */
function music(seconds) {
  const d = stereo(seconds)
  const beat = 60 / 92
  const bar = beat * 4
  const chordLen = bar * 2
  // acordes (MIDI): Dmaj9, Bm9, Gmaj9, A(add9)
  const chords = [
    { pad: [50, 57, 61, 64, 66], arp: [62, 66, 69, 73, 76], bass: 38 },
    { pad: [47, 54, 57, 61, 62], arp: [59, 62, 66, 69, 73], bass: 35 },
    { pad: [43, 50, 54, 57, 59], arp: [55, 59, 62, 66, 69], bass: 31 },
    { pad: [45, 52, 59, 61, 64], arp: [57, 61, 64, 69, 71], bass: 33 },
  ]
  // onda dente-de-serra suavizada (poucos harmônicos) em tabela
  const TABLE = 4096
  const table = new Float32Array(TABLE)
  for (let i = 0; i < TABLE; i++) for (let h = 1; h <= 12; h++) table[i] += Math.sin((TAU * h * i) / TABLE) / h ** 1.35
  const look = (ph) => {
    const x = (ph - Math.floor(ph)) * TABLE
    const i = Math.floor(x)
    return table[i] + (table[(i + 1) % TABLE] - table[i]) * (x - i)
  }

  const pads = stereo(seconds)
  const arps = stereo(seconds)
  const drums = stereo(seconds)
  const total = Math.ceil(seconds / chordLen)

  for (let c = 0; c < total; c++) {
    const chord = chords[c % chords.length]
    const start = c * chordLen
    // pad: ataque lento, sobreposição de 1 s com o próximo acorde
    chord.pad.forEach((m, v) => {
      const f = hz(m)
      const len = chordLen + 1.2
      const r = rng(100 + c * 10 + v)
      const ph = [r(), r()]
      const lfo = 0.08 + r() * 0.12
      addMono(pads, tone(len, (t) => {
        const a = Math.min(1, t / 0.9) * Math.min(1, (len - t) / 1.1)
        const s = look((ph[0] += (f * 1.0035) / SR)) + look((ph[1] += (f * 0.9965) / SR))
        return s * a * (0.8 + 0.2 * Math.sin(TAU * lfo * t)) * 0.05
      }), start, 1, (v / (chord.pad.length - 1) - 0.5) * 0.8)
    })
    // baixo: tônica em mínimas, entra no 3º compasso
    if (start >= bar * 2) {
      for (let h = 0; h < 4; h++) {
        const f = hz(chord.bass)
        addMono(pads, tone(beat * 2, (t) => Math.min(1, t / 0.03) * Math.exp(-t / 1.4) * Math.min(1, (beat * 2 - t) / 0.05) * (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t)) * 0.085), start + h * beat * 2)
      }
    }
    // arpejo em colcheias, a partir do 3º compasso
    if (start >= bar * 2) {
      const pattern = [0, 2, 3, 4, 3, 2, 1, 2]
      for (let k = 0; k < 16; k++) {
        const m = chord.arp[pattern[k % 8]]
        const f = hz(m)
        const vel = k % 4 === 0 ? 1 : 0.7
        addMono(arps, tone(0.9, (t) => env(t, 0.004, 0.22) * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t) + 0.08 * Math.sin(TAU * 3 * f * t)) * 0.055 * vel), start + k * (beat / 2), 1, k % 2 ? 0.35 : -0.35)
      }
    }
    // percussão leve a partir do 9º compasso
    if (start >= bar * 8) {
      for (let b = 0; b < 8; b++) {
        const at = start + b * beat
        if (b % 2 === 0) {
          let ph = 0
          addMono(drums, tone(0.35, (t) => {
            ph += (TAU * (48 + 62 * Math.exp(-t / 0.03))) / SR
            return Math.sin(ph) * Math.exp(-t / 0.12) * 0.19
          }), at)
        } else {
          addMono(drums, biquad(noise(0.12, rand), 'bp', 1900, 0.9).map((v, i) => v * Math.exp(-i / SR / 0.04) * 0.07), at, 1, 0.1)
        }
        for (let s = 0; s < 4; s++) {
          const accent = s === 2 ? 1 : s === 0 ? 0.5 : 0.7
          addMono(drums, biquad(noise(0.06, rand), 'hp', 6500, 0.7).map((v, i) => v * Math.exp(-i / SR / 0.018) * 0.03 * accent), at + s * (beat / 4), 1, 0.25)
        }
      }
    }
  }
  pingPong(arps, beat * 0.75, 0.38, 0.35)
  reverb(arps, { wet: 0.35, room: 0.86 })
  reverb(pads, { wet: 0.3, room: 0.88, damp: 0.4 })
  reverb(drums, { wet: 0.12, room: 0.7 })
  for (let i = 0; i < d.L.length; i++) {
    d.L[i] = pads.L[i] + arps.L[i] + drums.L[i]
    d.R[i] = pads.R[i] + arps.R[i] + drums.R[i]
  }
  // tira o subgrave (ronco em caixas pequenas) e um pouco do embolado em 200–300 Hz
  for (const ch of ['L', 'R']) d[ch] = biquad(biquad(d[ch], 'hp', 45, 0.7), 'hp', 45, 0.7)
  normalize(d, 0.85)
  fadeEdges(d, 2, 3)
  return d
}

const seconds = Number(process.argv[2] ?? 150)
writeWav(path.join(out, 'music.wav'), music(seconds))
console.log(`[sound] trilha de ${seconds}s em public/audio/music.wav`)
