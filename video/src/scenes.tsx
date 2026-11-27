import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { CHAPTERS, type Lang, type Scene } from './script'
import { C } from './theme'
import { scenePlan } from './durations'
import { lerp, sample, seconds, VIEW, type Camera, type Shot, type Shots } from './timeline'

type Of<T extends Scene['type']> = Extract<Scene, { type: T }>

/** Entrada padrão: sobe e aparece, com atraso em quadros. */
function useRise(delay = 0, distance = 30) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const p = spring({ frame: frame - delay, fps, config: { damping: 200, mass: 0.35 } })
  return { opacity: p, transform: `translateY(${(1 - p) * distance}px)` }
}

const Backdrop = () => (
  <AbsoluteFill style={{ background: `radial-gradient(1200px 800px at 85% 10%, ${C.dark}, ${C.deep} 70%)` }}>
    <AbsoluteFill style={{ opacity: 0.12, backgroundImage: `radial-gradient(${C.lime} 1.2px, transparent 1.2px)`, backgroundSize: '34px 34px', maskImage: 'radial-gradient(ellipse at 20% 90%, black, transparent 60%)' }} />
  </AbsoluteFill>
)

const Logo = ({ height }: { height: number }) => <Img src={staticFile('logo-branca.png')} style={{ height }} />

// ------------------------------------------------------------------ abertura e encerramento
export function Cover({ scene, lang }: { scene: Of<'cover'>; lang: Lang }) {
  const frame = useCurrentFrame()
  const scale = interpolate(frame, [0, 130], [1.1, 1])
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <Img src={staticFile('banner-lp.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '75% center', transform: `scale(${scale})` }} />
      <AbsoluteFill style={{ background: 'linear-gradient(90deg, rgba(7,32,26,.97) 0%, rgba(7,32,26,.86) 48%, rgba(7,32,26,.15) 100%)' }} />
      <AbsoluteFill style={{ padding: '0 150px', justifyContent: 'center', color: C.white }}>
        <div style={useRise(2)}><Logo height={110} /></div>
        <h1 style={{ ...useRise(8), fontSize: 92, lineHeight: 1.08, fontWeight: 800, marginTop: 70, letterSpacing: -2 }}>
          {scene.title[lang]}
          <br />
          <span style={{ color: C.lime }}>{scene.highlight[lang]}</span>
        </h1>
        <p style={{ ...useRise(16), fontSize: 34, lineHeight: 1.45, maxWidth: 820, color: C.muted, marginTop: 30 }}>{scene.subtitle[lang]}</p>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

export function End({ scene, lang }: { scene: Of<'end'>; lang: Lang }) {
  return (
    <AbsoluteFill style={{ color: C.white }}>
      <Backdrop />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={useRise(0)}><Logo height={120} /></div>
        <h1 style={{ ...useRise(6), fontSize: 78, fontWeight: 800, lineHeight: 1.12, marginTop: 56, letterSpacing: -1.5 }}>
          {scene.title[lang]}
          <br />
          <span style={{ color: C.lime }}>{scene.highlight[lang]}</span>
        </h1>
        <div style={{ display: 'flex', gap: 28, marginTop: 60 }}>
          {scene.lines.map((line, i) => (
            <div key={line.en} style={{ ...useRise(16 + i * 5), background: i === 0 ? C.lime : 'transparent', color: i === 0 ? C.deep : C.white, border: `3px solid ${C.lime}`, padding: '20px 36px', fontSize: 30, fontWeight: 700 }}>{line[lang]}</div>
          ))}
        </div>
        <p style={{ position: 'absolute', bottom: 48, fontSize: 21, color: C.muted, opacity: 0.8 }}>{scene.note[lang]}</p>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

// ------------------------------------------------------------------ quatro lados
export function Actors({ scene, lang }: { scene: Of<'actors'>; lang: Lang }) {
  return (
    <AbsoluteFill style={{ color: C.white }}>
      <Backdrop />
      <AbsoluteFill style={{ justifyContent: 'center', padding: '0 120px' }}>
        <h2 style={{ ...useRise(0), fontSize: 66, fontWeight: 800, textAlign: 'center', letterSpacing: -1 }}>{scene.title[lang]}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 28, marginTop: 70 }}>
          {scene.actors.map((a, i) => (
            <div key={a.name.en} style={{ ...useRise(8 + i * 7, 60), background: 'rgba(255,255,255,.06)', borderTop: `6px solid ${C.lime}`, padding: '40px 32px', minHeight: 300 }}>
              <div style={{ width: 64, height: 64, display: 'grid', placeItems: 'center', background: C.lime, color: C.deep, fontSize: 30, fontWeight: 800 }}>{i + 1}</div>
              <h3 style={{ fontSize: 36, fontWeight: 700, marginTop: 34 }}>{a.name[lang]}</h3>
              <p style={{ fontSize: 26, lineHeight: 1.45, color: C.muted, marginTop: 14 }}>{a.text[lang]}</p>
            </div>
          ))}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

// ------------------------------------------------------------------ cabeçalho de capítulo
function Chapters({ active, lang }: { active: number; lang: Lang }) {
  return (
    <div style={{ position: 'absolute', left: 80, right: 80, bottom: 40, display: 'grid', gridTemplateColumns: `repeat(${CHAPTERS.length}, 1fr)`, gap: 10 }}>
      {CHAPTERS.map((name, i) => (
        <div key={name.en}>
          <div style={{ height: 5, background: i <= active ? C.lime : 'rgba(255,255,255,.14)' }} />
          <p style={{ fontSize: 18, marginTop: 10, fontWeight: i === active ? 700 : 400, color: i === active ? C.white : 'rgba(255,255,255,.45)' }}>{name[lang]}</p>
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ tela da plataforma: rolagem, zoom, cursor e cliques
const FRAME = { x: 600, y: 90, w: 1240, bar: 44 }
const K = FRAME.w / VIEW.w // px da tela capturada → px do vídeo
const SCREEN_H = VIEW.h * K

const mixCamera = (a: Camera, b: Camera, p: number): Camera => ({ s: lerp(a.s, b.s, p), tx: lerp(a.tx, b.tx, p), ty: lerp(a.ty, b.ty, p) })

/** Uma captura na posição de rolagem; menu lateral e topo ficam parados por cima da página inteira. */
function ShotLayer({ lang, name, shot, scroll, opacity }: { lang: Lang; name: string; shot: Shot; scroll: number; opacity: number }) {
  const view = staticFile(`shots/${lang}/${name}.png`)
  return (
    <div style={{ position: 'absolute', inset: 0, opacity, overflow: 'hidden', background: '#f6f8f9' }}>
      {shot.full ? (
        <>
          <Img src={staticFile(`shots/${lang}/${name}.full.png`)} style={{ position: 'absolute', left: 0, top: -scroll * K, width: FRAME.w, height: shot.height * K, maxWidth: 'none' }} />
          {shot.fixed.map((r, i) => (
            <div key={i} style={{ position: 'absolute', left: r.x * K, top: r.y * K, width: r.w * K, height: r.h * K, overflow: 'hidden' }}>
              <Img src={view} style={{ position: 'absolute', left: -r.x * K, top: -r.y * K, width: FRAME.w, height: SCREEN_H, maxWidth: 'none' }} />
            </div>
          ))}
        </>
      ) : (
        <Img src={view} style={{ width: FRAME.w, height: SCREEN_H, display: 'block' }} />
      )}
    </div>
  )
}

const Pointer = ({ scale }: { scale: number }) => (
  <svg width={34} height={34} viewBox="0 0 24 24" style={{ transform: `scale(${scale})`, transformOrigin: '3px 2px', filter: 'drop-shadow(0 3px 5px rgba(0,0,0,.35))' }}>
    <path d="M3 2l7.5 18.5 2.6-7.4 7.4-2.6z" fill="#fff" stroke="#07201a" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
)

export function ScreenScene({ scene, lang, shots }: { scene: Of<'screen'>; lang: Lang; shots: Shots }) {
  const frame = useCurrentFrame()
  const plan = scenePlan(scene, lang)

  // tela atual (com transição curta a partir da anterior) e a rolagem de cada uma
  const index = plan.shots.reduce((acc, s, i) => (frame >= s.at ? i : acc), 0)
  const current = plan.shots[index]!
  const previous = index > 0 ? plan.shots[index - 1]! : null
  const fade = current.fade ? interpolate(frame, [current.at, current.at + current.fade], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1
  const scrollAt = (f: number) => sample(plan.scroll, f, 0, lerp)
  const scroll = scrollAt(frame)
  const camera = sample(plan.camera, frame, { s: 1, tx: 0, ty: 0 }, mixCamera)

  const firstCursor = plan.cursor[0]
  const cursor = sample(plan.cursor, frame, { x: VIEW.w * 0.72, y: VIEW.h * 0.82 }, (a, b, p) => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) }))
  const cursorOpacity = firstCursor ? interpolate(frame, [firstCursor.at - 6, firstCursor.at + 2], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0
  const pressing = plan.clicks.some((c) => frame >= c.at - 1 && frame < c.at + 5)
  const url = plan.urls.reduce((acc, u) => (frame >= u.at ? u.url : acc), scene.url)
  const bulletGap = Math.min(40, Math.round(plan.frames / (scene.bullets.length + 2)))

  return (
    <AbsoluteFill style={{ color: C.white }}>
      <Backdrop />
      <div style={{ position: 'absolute', left: 80, top: 90, width: 460 }}>
        <p style={{ ...useRise(0), fontSize: 22, fontWeight: 700, letterSpacing: 4, textTransform: 'uppercase', color: C.lime }}>{CHAPTERS[scene.chapter]![lang]}</p>
        <h2 style={{ ...useRise(2), fontSize: 52, lineHeight: 1.14, fontWeight: 800, marginTop: 18, letterSpacing: -0.8 }}>{scene.title[lang]}</h2>
        <ul style={{ listStyle: 'none', padding: 0, marginTop: 44 }}>
          {scene.bullets.map((b, i) => (
            <Bullet key={b.en} delay={8 + i * bulletGap} text={b[lang]} />
          ))}
        </ul>
      </div>

      <div style={{ ...useRise(0, 40), position: 'absolute', left: FRAME.x, top: FRAME.y, width: FRAME.w, boxShadow: '0 40px 90px rgba(0,0,0,.45)', borderRadius: 14, overflow: 'hidden', background: '#e9eef0' }}>
        <div style={{ height: FRAME.bar, display: 'flex', alignItems: 'center', gap: 9, padding: '0 18px' }}>
          {['#e0665a', '#e7b64c', '#5fb96a'].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />)}
          <span style={{ marginLeft: 20, background: C.white, color: '#5b6670', fontSize: 17, padding: '4px 18px', borderRadius: 6, minWidth: 420 }}>amazontrade{url}</span>
        </div>
        <div style={{ position: 'relative', width: FRAME.w, height: SCREEN_H, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', inset: 0, transformOrigin: '0 0', transform: `translate(${camera.tx * FRAME.w}px, ${camera.ty * SCREEN_H}px) scale(${camera.s})` }}>
            {previous && fade < 1 && <ShotLayer lang={lang} name={previous.name} shot={shots[previous.name]!} scroll={scrollAt(current.at - 1)} opacity={1} />}
            <ShotLayer lang={lang} name={current.name} shot={shots[current.name]!} scroll={scroll} opacity={fade} />

            {plan.highlights.map((h, i) => {
              if (frame < h.from || frame >= h.to || h.shot !== current.name) return null
              const m = shots[h.shot]!.marks[h.mark]!
              const top = (m.y - (m.fixed || !shots[h.shot]!.full ? 0 : scroll)) * K
              const o = interpolate(frame, [h.from, h.from + 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
              return <div key={i} style={{ position: 'absolute', left: m.x * K - 5, top: top - 5, width: m.w * K + 10, height: m.h * K + 10, border: `${3 / camera.s + 1}px solid ${C.lime}`, boxShadow: `0 0 0 4000px rgba(7,32,26,${0.28 * o})`, opacity: o }} />
            })}

            {plan.clicks.map((c, i) => {
              const p = (frame - c.at) / 14
              if (p < 0 || p > 1) return null
              const size = 20 + p * 90
              return <div key={i} style={{ position: 'absolute', left: c.x * K - size / 2, top: c.y * K - size / 2, width: size, height: size, borderRadius: size, border: `4px solid ${C.lime}`, background: `rgba(169,212,63,${0.35 * (1 - p)})`, opacity: 1 - p }} />
            })}

            <div style={{ position: 'absolute', left: cursor.x * K - 4, top: cursor.y * K - 3, opacity: cursorOpacity }}>
              <Pointer scale={(pressing ? 0.82 : 1) / Math.sqrt(camera.s)} />
            </div>
          </div>
        </div>
      </div>
      <Chapters active={scene.chapter} lang={lang} />
    </AbsoluteFill>
  )
}

function Bullet({ delay, text }: { delay: number; text: string }) {
  return (
    <li style={{ ...useRise(delay, 22), display: 'flex', gap: 18, fontSize: 27, lineHeight: 1.4, color: C.muted, marginBottom: 26 }}>
      <span style={{ flex: '0 0 14px', height: 14, background: C.lime, marginTop: 12 }} />
      {text}
    </li>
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

export function PathScene({ scene, lang }: { scene: Of<'path'>; lang: Lang }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const total = seconds(scene.seconds)
  const draw = interpolate(frame, [6, total * 0.68], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const [label, first, second] = scene.exceptions
  return (
    <AbsoluteFill style={{ color: C.white }}>
      <Backdrop />
      <h2 style={{ ...useRise(0), position: 'absolute', top: 100, width: '100%', textAlign: 'center', fontSize: 62, fontWeight: 800 }}>{scene.title[lang]}</h2>
      <svg width={1920} height={1080} style={{ position: 'absolute' }}>
        <path d={PATH} fill="none" stroke="rgba(169,212,63,.14)" strokeWidth={46} strokeLinecap="round" />
        <path d={PATH} fill="none" stroke={C.lime} strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
      </svg>
      {scene.stages.map((s, i) => {
        const node = NODES[i]!
        const reach = 6 + (total * 0.68 - 6) * (i / (scene.stages.length - 1))
        const p = spring({ frame: frame - reach + 5, fps, config: { damping: 14, mass: 0.6 } })
        const above = node.y < 500
        return (
          <div key={s.name.en}>
            <div style={{ position: 'absolute', left: node.x - 48, top: node.y - 48, width: 96, height: 96, borderRadius: 48, background: C.lime, color: C.deep, display: 'grid', placeItems: 'center', fontSize: 38, fontWeight: 800, transform: `scale(${p})`, boxShadow: `0 0 0 10px ${C.deep}, 0 0 0 12px rgba(169,212,63,.5)` }}>{i + 1}</div>
            <div style={{ position: 'absolute', left: node.x - 160, width: 320, top: above ? node.y - 170 : node.y + 80, textAlign: 'center', opacity: Math.min(1, p) }}>
              <p style={{ fontSize: 32, fontWeight: 700, margin: 0 }}>{s.name[lang]}</p>
              <p style={{ fontSize: 24, color: C.muted, margin: '8px 0 0' }}>{s.text[lang]}</p>
            </div>
          </div>
        )
      })}
      <p style={{ ...useRise(Math.round(total * 0.6)), position: 'absolute', top: 870, width: '100%', textAlign: 'center', fontSize: 27, color: C.muted }}>
        {label[lang]} <b style={{ color: C.white }}>{first[lang]}</b> {lang === 'pt' ? 'e' : 'and'} <b style={{ color: C.white }}>{second[lang]}</b>
      </p>
      <Chapters active={scene.chapter} lang={lang} />
    </AbsoluteFill>
  )
}
