/** Converte a lista de ações de uma cena em um estado por quadro (tela atual, rolagem, câmera, cursor, clique). */
import type { Action } from './script'

export const FPS = 30
export const VIEW = { w: 1440, h: 900 }

export interface Mark {
  x: number
  y: number
  w: number
  h: number
  fixed?: boolean
}
export interface Shot {
  height: number
  full: boolean
  fixed: Mark[]
  marks: Record<string, Mark>
}
export type Shots = Record<string, Shot>

export interface Camera {
  s: number
  /** deslocamento em frações do quadro */
  tx: number
  ty: number
}
const HOME: Camera = { s: 1, tx: 0, ty: 0 }

interface Tween<T> {
  at: number
  frames: number
  to: T
}
export interface Plan {
  frames: number
  shots: { at: number; name: string; fade: number }[]
  /** rolagem por tela (px CSS): lista de movimentos em ordem */
  scroll: Tween<number>[]
  camera: Tween<Camera>[]
  cursor: Tween<{ x: number; y: number }>[]
  clicks: { at: number; x: number; y: number }[]
  highlights: { from: number; to: number; shot: string; mark: string }[]
  urls: { at: number; url: string }[]
  /** efeitos sonoros, em quadros a partir do início da cena */
  sfx: { at: number; kind: Sfx }[]
}
export type Sfx = 'click' | 'pop' | 'swish' | 'typing'

/** Ritmo geral do vídeo: 1.15 = 15% mais rápido que os tempos escritos no roteiro. */
export const SPEED = 1.15
const sec = (s: number) => Math.round((s * FPS) / SPEED)
export const seconds = sec
export const INTRO = sec(0.45)
export const TAIL = sec(0.5)

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const maxScroll = (shot: Shot) => (shot.full ? Math.max(0, shot.height - VIEW.h) : 0)

/** Enquadra um retângulo (em px da tela visível) sem mostrar área fora da imagem. */
function frameRect(r: Mark, zoom: number): Camera {
  const fw = r.w / VIEW.w
  const fh = r.h / VIEW.h
  const s = Math.max(1, Math.min(zoom, 0.94 / Math.max(fw, 0.01), 0.94 / Math.max(fh, 0.01)))
  const place = (center: number) => clamp(0.5 - center * s, 1 - s, 0)
  return { s, tx: place(r.x / VIEW.w + fw / 2), ty: place(r.y / VIEW.h + fh / 2) }
}

/**
 * `stretch` alonga as pausas e movimentos escritos no roteiro (para caber a narração);
 * `minFrames` segura a última tela até esse total de quadros.
 */
export function buildPlan(scene: { id: string; shot: string; url: string; actions: Action[] }, shots: Shots, stretch = 1, minFrames = 0): Plan {
  const sec = (s: number) => Math.round((s * FPS * stretch) / SPEED)
  const shot = (name: string) => {
    const s = shots[name]
    if (!s) throw new Error(`[${scene.id}] captura inexistente: ${name}`)
    return s
  }
  const plan: Plan = { frames: 0, shots: [{ at: 0, name: scene.shot, fade: 0 }], scroll: [], camera: [], cursor: [], clicks: [], highlights: [], urls: [{ at: 0, url: scene.url }], sfx: [] }
  let t = INTRO
  let current = scene.shot
  let scroll = 0
  let openHighlight: number | null = null

  const mark = (name: string) => {
    const m = shot(current).marks[name]
    if (!m) throw new Error(`[${scene.id}] destaque "${name}" não existe em ${current}`)
    return m
  }
  /** retângulo do destaque na tela visível, dada a rolagem */
  const onScreen = (m: Mark, at: number): Mark => ({ ...m, y: m.fixed ? m.y : m.y - at })
  const scrollTarget = (m: Mark) => clamp(m.y - Math.max(120, (VIEW.h - m.h) / 2), 0, maxScroll(shot(current)))
  const endHighlight = () => {
    if (openHighlight !== null) plan.highlights[openHighlight]!.to = t
    openHighlight = null
  }
  const moveScroll = (to: number, frames: number) => {
    if (Math.abs(to - scroll) < 1) return
    if (frames > 0 && Math.abs(to - scroll) > 160) plan.sfx.push({ at: t, kind: 'swish' })
    plan.scroll.push({ at: t, frames, to })
    scroll = to
  }
  const swap = (name: string, at: number, keep: boolean | undefined) => {
    current = name
    scroll = keep ? clamp(scroll, 0, maxScroll(shot(name))) : 0
    plan.shots.push({ at, name, fade: 5 })
    plan.scroll.push({ at, frames: 0, to: scroll })
  }

  for (const a of scene.actions) {
    switch (a.do) {
      case 'wait':
        t += sec(a.s)
        break
      case 'scroll': {
        endHighlight()
        const frames = sec(a.s ?? 0.9)
        plan.camera.push({ at: t, frames: Math.min(frames, 10), to: HOME })
        moveScroll(typeof a.to === 'number' ? clamp(a.to, 0, maxScroll(shot(current))) : scrollTarget(mark(a.to)), frames)
        t += frames + sec(0.15)
        break
      }
      case 'zoom': {
        endHighlight()
        const frames = sec(a.s ?? 1.4)
        if (a.to === null) plan.camera.push({ at: t, frames: 12, to: HOME })
        else {
          let r = onScreen(mark(a.to), scroll)
          if (r.y < 70 || r.y + Math.min(r.h, 600) > VIEW.h) {
            moveScroll(scrollTarget(mark(a.to)), 14)
            r = onScreen(mark(a.to), scroll)
          }
          const visible = { ...r, y: clamp(r.y, 0, VIEW.h), h: Math.min(r.h, VIEW.h - clamp(r.y, 0, VIEW.h)) }
          plan.camera.push({ at: t, frames: 13, to: frameRect(visible, a.zoom ?? 1.5) })
          plan.highlights.push({ from: t + 8, to: Number.MAX_SAFE_INTEGER, shot: current, mark: a.to })
          plan.sfx.push({ at: t + 8, kind: 'pop' })
          openHighlight = plan.highlights.length - 1
        }
        t += frames
        break
      }
      case 'click': {
        endHighlight()
        const m = mark(a.on)
        const r0 = onScreen(m, scroll)
        let travel = sec(0.45)
        if (r0.y < 80 || r0.y + r0.h > VIEW.h - 20) {
          moveScroll(scrollTarget(m), sec(0.55))
          travel = sec(0.65)
        }
        const r = onScreen(m, scroll)
        // linhas largas: clica perto do começo
        const point = { x: r.w > 500 ? r.x + 140 : r.x + r.w / 2, y: r.y + r.h / 2 }
        plan.camera.push({ at: t, frames: travel, to: frameRect({ x: point.x - 150, y: point.y - 90, w: 300, h: 180 }, a.zoom ?? 1.3) })
        plan.cursor.push({ at: t, frames: travel, to: point })
        const clickAt = t + travel + 2
        plan.clicks.push({ at: clickAt, ...point })
        plan.sfx.push({ at: clickAt, kind: 'click' })
        const swapAt = clickAt + 6
        const t0 = t
        t = swapAt
        swap(a.then, swapAt, a.keep)
        if (a.url) plan.urls.push({ at: swapAt, url: a.url })
        plan.camera.push({ at: swapAt + 3, frames: 11, to: HOME })
        t = Math.max(t0 + sec(a.s ?? 1.25), swapAt + sec(0.5))
        break
      }
      case 'show': {
        endHighlight()
        // formulário sendo preenchido: o som de digitação vem antes da tela já preenchida
        if (a.sound === 'typing') plan.sfx.push({ at: Math.max(0, t - 16), kind: 'typing' })
        swap(a.shot, t, a.keep ?? true)
        t += sec(a.s ?? 0.8)
        break
      }
    }
  }
  plan.frames = Math.max(t + TAIL, minFrames)
  return plan
}

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)

/** Valor de uma sequência de movimentos no quadro `frame`. */
export function sample<T>(tweens: Tween<T>[], frame: number, initial: T, mix: (a: T, b: T, p: number) => T): T {
  let value = initial
  for (const tw of tweens) {
    if (frame < tw.at) break
    const p = tw.frames === 0 ? 1 : ease(clamp((frame - tw.at) / tw.frames, 0, 1))
    value = mix(value, tw.to, p)
  }
  return value
}

export const lerp = (a: number, b: number, p: number) => a + (b - a) * p
