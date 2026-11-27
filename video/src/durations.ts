/**
 * Linha do tempo do vídeo inteiro: duração de cada cena (o maior entre a animação e a narração), início de cada
 * cena e os eventos de som. Sem React: usado pela composição, pela mixagem e pelo gerador de roteiro.
 */
import narrationEn from './audio/en.json'
import narrationPt from './audio/pt.json'
import { SCENES, type Lang, type Scene } from './script'
import en from './shots/en.json'
import pt from './shots/pt.json'
import { TRANSITION } from './theme'
import { buildPlan, FPS, seconds, type Plan, type Sfx, type Shots } from './timeline'

export const SHOTS = { pt, en } as unknown as Record<Lang, Shots>

export interface Narration {
  /** caminho em public/ */
  file: string
  /** duração da fala, em segundos */
  seconds: number
}
export const NARRATION = { pt: narrationPt, en: narrationEn } as unknown as Record<Lang, Record<string, Narration>>

/** A fala começa um pouco depois de a cena entrar e termina antes da transição para a próxima. */
export const SPEECH_DELAY = 8
const SPEECH_TAIL = 12
/** Quanto as ações de uma cena de tela podem ser alongadas antes de simplesmente segurar a última tela. */
const MAX_STRETCH = 1.45

const speechFrames = (scene: Scene, lang: Lang) => {
  const n = NARRATION[lang][scene.id]
  return n ? SPEECH_DELAY + Math.ceil(n.seconds * FPS) + SPEECH_TAIL + TRANSITION : 0
}

/** Plano de uma cena de tela já ajustado à narração. */
export function scenePlan(scene: Extract<Scene, { type: 'screen' }>, lang: Lang): Plan {
  const need = speechFrames(scene, lang)
  let stretch = 1
  let plan = buildPlan(scene, SHOTS[lang])
  for (let i = 0; i < 4 && plan.frames < need && stretch < MAX_STRETCH; i++) {
    stretch = Math.min(MAX_STRETCH, stretch * (need / plan.frames))
    plan = buildPlan(scene, SHOTS[lang], stretch)
  }
  return plan.frames >= need ? plan : buildPlan(scene, SHOTS[lang], stretch, need)
}

export const sceneFrames = (scene: Scene, lang: Lang) =>
  scene.type === 'screen' ? scenePlan(scene, lang).frames : Math.max(seconds(scene.seconds), speechFrames(scene, lang))

export interface Placed {
  scene: Scene
  /** primeiro quadro da cena no vídeo (as cenas se sobrepõem durante a transição) */
  start: number
  frames: number
  plan: Plan | null
}

export function layout(lang: Lang): Placed[] {
  let start = 0
  return SCENES.map((scene) => {
    const plan = scene.type === 'screen' ? scenePlan(scene, lang) : null
    const frames = plan ? plan.frames : sceneFrames(scene, lang)
    const placed = { scene, start, frames, plan }
    start += frames - TRANSITION
    return placed
  })
}

export const totalFrames = (lang: Lang) => {
  const all = layout(lang)
  const last = all[all.length - 1]!
  return last.start + last.frames
}

export type SoundKind = Sfx | 'whoosh' | 'rise' | 'chime' | 'tick' | `note${1 | 2 | 3 | 4 | 5}`

/** Todos os efeitos sonoros do vídeo, em quadros absolutos. */
export function soundEvents(lang: Lang): { at: number; kind: SoundKind }[] {
  const out: { at: number; kind: SoundKind }[] = []
  for (const [i, p] of layout(lang).entries()) {
    if (i > 0) out.push({ at: Math.max(0, p.start - 6), kind: 'whoosh' })
    const s = p.scene
    if (s.type === 'screen') for (const e of p.plan!.sfx) out.push({ at: p.start + e.at, kind: e.kind })
    if (s.type === 'cover') out.push({ at: p.start, kind: 'rise' })
    if (s.type === 'end') out.push({ at: p.start + 4, kind: 'chime' })
    // cartões entrando um a um (mesmo atraso da animação em scenes.tsx)
    if (s.type === 'actors') s.actors.forEach((_, k) => out.push({ at: p.start + 10 + k * 7, kind: 'tick' }))
    // cada etapa do caminho acende com uma nota, subindo (mesmo cálculo de PathScene)
    if (s.type === 'path') {
      const total = seconds(s.seconds)
      s.stages.forEach((_, k) => out.push({ at: p.start + Math.round(6 + (total * 0.68 - 6) * (k / (s.stages.length - 1))), kind: `note${(k + 1) as 1 | 2 | 3 | 4 | 5}` }))
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/** Intervalos (quadros absolutos) em que há narração — a música abaixa nesses trechos. */
export function speechSpans(lang: Lang): [number, number][] {
  return layout(lang)
    .filter((p) => NARRATION[lang][p.scene.id])
    .map((p) => {
      const from = p.start + SPEECH_DELAY
      return [from, from + Math.ceil(NARRATION[lang][p.scene.id]!.seconds * FPS)] as [number, number]
    })
}
