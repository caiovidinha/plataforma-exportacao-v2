import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { CHAPTERS, type Rect, type Scene } from './script'
import shots from './shots.json'
import { C, FPS } from './theme'

type Of<T extends Scene['type']> = Extract<Scene, { type: T }>

/** Entrada padrão: sobe e aparece, com atraso em quadros. */
function useRise(delay = 0, distance = 36) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const p = spring({ frame: frame - delay, fps, config: { damping: 200, mass: 0.7 } })
  return { opacity: p, transform: `translateY(${(1 - p) * distance}px)` }
}

const Backdrop = () => (
  <AbsoluteFill style={{ background: `radial-gradient(1200px 800px at 85% 10%, ${C.dark}, ${C.deep} 70%)` }}>
    <AbsoluteFill style={{ opacity: 0.12, backgroundImage: `radial-gradient(${C.lime} 1.2px, transparent 1.2px)`, backgroundSize: '34px 34px', maskImage: 'radial-gradient(ellipse at 20% 90%, black, transparent 60%)' }} />
  </AbsoluteFill>
)

const Logo = ({ height }: { height: number }) => <Img src={staticFile('logo-branca.png')} style={{ height }} />

// ------------------------------------------------------------------ abertura e encerramento
export function Cover({ scene }: { scene: Of<'cover'> }) {
  const frame = useCurrentFrame()
  const scale = interpolate(frame, [0, 220], [1.08, 1])
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Img src={staticFile('banner-lp.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '75% center', transform: `scale(${scale})` }} />
      <AbsoluteFill style={{ background: 'linear-gradient(90deg, rgba(7,32,26,.97) 0%, rgba(7,32,26,.86) 48%, rgba(7,32,26,.15) 100%)' }} />
      <AbsoluteFill style={{ padding: '0 150px', justifyContent: 'center', color: C.white }}>
        <div style={useRise(4)}><Logo height={110} /></div>
        <h1 style={{ ...useRise(14), fontSize: 92, lineHeight: 1.08, fontWeight: 800, marginTop: 70, letterSpacing: -2 }}>
          {scene.title}
          <br />
          <span style={{ color: C.lime }}>{scene.highlight}</span>
        </h1>
        <p style={{ ...useRise(30), fontSize: 34, lineHeight: 1.45, maxWidth: 820, color: C.muted, marginTop: 30 }}>{scene.subtitle}</p>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

export function End({ scene }: { scene: Of<'end'> }) {
  return (
    <AbsoluteFill style={{ color: C.white }}>
      <Backdrop />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={useRise(0)}><Logo height={120} /></div>
        <h1 style={{ ...useRise(10), fontSize: 78, fontWeight: 800, lineHeight: 1.12, marginTop: 56, letterSpacing: -1.5 }}>
          {scene.title}
          <br />
          <span style={{ color: C.lime }}>{scene.highlight}</span>
        </h1>
        <div style={{ display: 'flex', gap: 28, marginTop: 60 }}>
          {scene.lines.map((line, i) => (
            <div key={line} style={{ ...useRise(28 + i * 8), background: i === 0 ? C.lime : 'transparent', color: i === 0 ? C.deep : C.white, border: `3px solid ${C.lime}`, padding: '20px 36px', fontSize: 30, fontWeight: 700 }}>{line}</div>
          ))}
        </div>
        <p style={{ position: 'absolute', bottom: 48, fontSize: 21, color: C.muted, opacity: 0.8 }}>{scene.note}</p>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

// ------------------------------------------------------------------ quatro lados
export function Actors({ scene }: { scene: Of<'actors'> }) {
  return (
    <AbsoluteFill style={{ color: C.white }}>
      <Backdrop />
      <AbsoluteFill style={{ justifyContent: 'center', padding: '0 120px' }}>
        <h2 style={{ ...useRise(0), fontSize: 66, fontWeight: 800, textAlign: 'center', letterSpacing: -1 }}>{scene.title}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 28, marginTop: 70 }}>
          {scene.actors.map((a, i) => (
            <div key={a.name} style={{ ...useRise(14 + i * 14, 60), background: 'rgba(255,255,255,.06)', borderTop: `6px solid ${C.lime}`, padding: '40px 32px', minHeight: 300 }}>
              <div style={{ width: 64, height: 64, display: 'grid', placeItems: 'center', background: C.lime, color: C.deep, fontSize: 30, fontWeight: 800 }}>{i + 1}</div>
              <h3 style={{ fontSize: 36, fontWeight: 700, marginTop: 34 }}>{a.name}</h3>
              <p style={{ fontSize: 26, lineHeight: 1.45, color: C.muted, marginTop: 14 }}>{a.text}</p>
            </div>
          ))}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

// ------------------------------------------------------------------ cabeçalho de capítulo
function Chapters({ active }: { active: number }) {
  return (
    <div style={{ position: 'absolute', left: 80, right: 80, bottom: 40, display: 'grid', gridTemplateColumns: `repeat(${CHAPTERS.length}, 1fr)`, gap: 10 }}>
      {CHAPTERS.map((name, i) => (
        <div key={name}>
          <div style={{ height: 5, background: i <= active ? C.lime : 'rgba(255,255,255,.14)' }} />
          <p style={{ fontSize: 18, marginTop: 10, fontWeight: i === active ? 700 : 400, color: i === active ? C.white : 'rgba(255,255,255,.45)' }}>{name}</p>
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ tela da plataforma com câmera
const FRAME = { x: 600, y: 90, w: 1240, bar: 44 }
const SCREEN_H = (FRAME.w * 900) / 1440

const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 }

function resolveRect(shot: string, mark: string | Rect): Rect | null {
  if (typeof mark !== 'string') return mark
  return (shots as Record<string, Record<string, Rect>>)[shot]?.[mark] ?? null
}

/** Estado da câmera para um retângulo: escala e deslocamento sem mostrar área fora da imagem. */
function camera(rect: Rect, zoom: number) {
  const s = Math.max(1, Math.min(zoom, 0.94 / Math.max(rect.w, 0.01), 0.94 / Math.max(rect.h, 0.01)))
  const clamp = (v: number) => Math.min(0, Math.max(1 - s, v))
  return { s, tx: clamp(0.5 - (rect.x + rect.w / 2) * s), ty: clamp(0.5 - (rect.y + rect.h / 2) * s) }
}

export function ScreenScene({ scene }: { scene: Of<'screen'> }) {
  const frame = useCurrentFrame()
  // duração DESTA cena (useVideoConfig devolve a do vídeo inteiro)
  const durationInFrames = Math.round(scene.seconds * FPS)
  const steps = scene.focus.map((f) => ({ start: Math.round(f.at * durationInFrames), rect: resolveRect(scene.shot, f.mark), zoom: f.zoom })).filter((s) => s.rect) as { start: number; rect: Rect; zoom: number }[]

  // interpola suavemente de um enquadramento ao próximo
  let state = camera(FULL, 1)
  for (const step of steps) {
    const to = camera(step.rect, step.zoom)
    const p = interpolate(frame, [step.start, step.start + 28], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) })
    state = { s: state.s + (to.s - state.s) * p, tx: state.tx + (to.tx - state.tx) * p, ty: state.ty + (to.ty - state.ty) * p }
  }
  const activeIndex = steps.reduce((acc, s, i) => (frame >= s.start + 14 ? i : acc), -1)
  const active = activeIndex >= 0 ? steps[activeIndex]! : null
  const glow = active ? interpolate(frame, [active.start + 14, active.start + 30], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0

  return (
    <AbsoluteFill style={{ color: C.white }}>
      <Backdrop />
      <div style={{ position: 'absolute', left: 80, top: 90, width: 460 }}>
        <p style={{ ...useRise(0), fontSize: 22, fontWeight: 700, letterSpacing: 4, textTransform: 'uppercase', color: C.lime }}>{CHAPTERS[scene.chapter]}</p>
        <h2 style={{ ...useRise(4), fontSize: 52, lineHeight: 1.14, fontWeight: 800, marginTop: 18, letterSpacing: -0.8 }}>{scene.title}</h2>
        <ul style={{ listStyle: 'none', padding: 0, marginTop: 44 }}>
          {scene.bullets.map((b, i) => (
            <li key={b} style={{ ...useRise(20 + i * Math.round(durationInFrames * 0.16), 24), display: 'flex', gap: 18, fontSize: 27, lineHeight: 1.4, color: C.muted, marginBottom: 26 }}>
              <span style={{ flex: '0 0 14px', height: 14, background: C.lime, marginTop: 12 }} />
              {b}
            </li>
          ))}
        </ul>
      </div>

      <div style={{ ...useRise(2, 60), position: 'absolute', left: FRAME.x, top: FRAME.y, width: FRAME.w, boxShadow: '0 40px 90px rgba(0,0,0,.45)', borderRadius: 14, overflow: 'hidden', background: '#e9eef0' }}>
        <div style={{ height: FRAME.bar, display: 'flex', alignItems: 'center', gap: 9, padding: '0 18px' }}>
          {['#e0665a', '#e7b64c', '#5fb96a'].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />)}
          <span style={{ marginLeft: 20, background: C.white, color: '#5b6670', fontSize: 17, padding: '4px 18px', borderRadius: 6, minWidth: 420 }}>amazontrade{scene.url}</span>
        </div>
        <div style={{ position: 'relative', width: FRAME.w, height: SCREEN_H, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, transformOrigin: '0 0', transform: `translate(${state.tx * FRAME.w}px, ${state.ty * SCREEN_H}px) scale(${state.s})` }}>
            <Img src={staticFile(`shots/${scene.shot}.png`)} style={{ width: FRAME.w, height: SCREEN_H, display: 'block' }} />
            {active && (
              <div style={{ position: 'absolute', left: active.rect.x * FRAME.w - 5, top: active.rect.y * SCREEN_H - 5, width: active.rect.w * FRAME.w + 10, height: active.rect.h * SCREEN_H + 10, border: `${3 / state.s + 1}px solid ${C.lime}`, boxShadow: `0 0 0 4000px rgba(7,32,26,${0.28 * glow})`, opacity: glow }} />
            )}
          </div>
        </div>
      </div>
      <Chapters active={scene.chapter} />
    </AbsoluteFill>
  )
}

// ------------------------------------------------------------------ caminho das etapas
const PATH = 'M 160,630 C 300,630 400,470 560,470 S 800,670 960,670 S 1200,470 1360,470 S 1640,610 1760,610'
const NODES = [
  { x: 160, y: 630 },
  { x: 560, y: 470 },
  { x: 960, y: 670 },
  { x: 1360, y: 470 },
  { x: 1760, y: 610 },
]

export function PathScene({ scene }: { scene: Of<'path'> }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const durationInFrames = Math.round(scene.seconds * FPS)
  const draw = interpolate(frame, [12, durationInFrames * 0.75], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill style={{ color: C.white }}>
      <Backdrop />
      <h2 style={{ ...useRise(0), position: 'absolute', top: 100, width: '100%', textAlign: 'center', fontSize: 62, fontWeight: 800 }}>{scene.title}</h2>
      <svg width={1920} height={1080} style={{ position: 'absolute' }}>
        <path d={PATH} fill="none" stroke="rgba(169,212,63,.14)" strokeWidth={46} strokeLinecap="round" />
        <path d={PATH} fill="none" stroke={C.lime} strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
      </svg>
      {scene.stages.map((s, i) => {
        const node = NODES[i]!
        const reach = 12 + (durationInFrames * 0.75 - 12) * (i / (scene.stages.length - 1))
        const p = spring({ frame: frame - reach + 6, fps, config: { damping: 14 } })
        const above = node.y < 500
        return (
          <div key={s.name}>
            <div style={{ position: 'absolute', left: node.x - 48, top: node.y - 48, width: 96, height: 96, borderRadius: 48, background: C.lime, color: C.deep, display: 'grid', placeItems: 'center', fontSize: 38, fontWeight: 800, transform: `scale(${p})`, boxShadow: `0 0 0 10px ${C.deep}, 0 0 0 12px rgba(169,212,63,.5)` }}>{i + 1}</div>
            <div style={{ position: 'absolute', left: node.x - 160, width: 320, top: above ? node.y - 170 : node.y + 80, textAlign: 'center', opacity: Math.min(1, p) }}>
              <p style={{ fontSize: 32, fontWeight: 700, margin: 0 }}>{s.name}</p>
              <p style={{ fontSize: 24, color: C.muted, margin: '8px 0 0' }}>{s.text}</p>
            </div>
          </div>
        )
      })}
      <p style={{ ...useRise(Math.round(durationInFrames * 0.7)), position: 'absolute', top: 870, width: '100%', textAlign: 'center', fontSize: 27, color: C.muted }}>
        Exceções previstas: <b style={{ color: C.white }}>não pagamento</b> e <b style={{ color: C.white }}>mercadoria recusada</b>
      </p>
      <Chapters active={scene.chapter} />
    </AbsoluteFill>
  )
}
