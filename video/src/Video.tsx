import { linearTiming, TransitionSeries } from '@remotion/transitions'
import { fade } from '@remotion/transitions/fade'
import { Fragment } from 'react'
import { AbsoluteFill, Html5Audio, interpolate, Sequence, staticFile } from 'remotion'
import { layout, NARRATION, SHOTS, soundEvents, speechSpans, SPEECH_DELAY, totalFrames, type SoundKind } from './durations'
import { Actors, Cover, End, PathScene, ScreenScene } from './scenes'
import type { Lang, Scene } from './script'
import { C, fontFamily, TRANSITION } from './theme'

export { totalFrames }

function Render({ scene, lang }: { scene: Scene; lang: Lang }) {
  switch (scene.type) {
    case 'cover':
      return <Cover scene={scene} lang={lang} />
    case 'actors':
      return <Actors scene={scene} lang={lang} />
    case 'screen':
      return <ScreenScene scene={scene} lang={lang} shots={SHOTS[lang]} />
    case 'path':
      return <PathScene scene={scene} lang={lang} />
    case 'end':
      return <End scene={scene} lang={lang} />
  }
}

// ------------------------------------------------------------------ mixagem
/** Volume de cada efeito (os arquivos são gerados por scripts/sound.mjs). */
const SFX_VOLUME: Record<SoundKind, number> = {
  click: 0.8, pop: 0.38, swish: 0.2, typing: 0.3, whoosh: 0.26, rise: 0.42, chime: 0.4, tick: 0.22,
  note1: 0.3, note2: 0.3, note3: 0.3, note4: 0.3, note5: 0.32,
}
const SFX_LENGTH: Record<SoundKind, number> = {
  click: 6, pop: 8, swish: 14, typing: 30, whoosh: 22, rise: 70, chime: 90, tick: 5,
  note1: 45, note2: 45, note3: 45, note4: 45, note5: 60,
}
const MUSIC = { full: 0.36, underVoice: 0.12, ramp: 12 }

function musicVolume(frame: number, spans: [number, number][], total: number) {
  // abaixa sob a narração (com rampa) e faz fade no começo e no fim
  let duck = 0
  for (const [a, b] of spans) duck = Math.max(duck, interpolate(frame, [a - MUSIC.ramp, a, b, b + MUSIC.ramp * 2], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }))
  const edges = interpolate(frame, [0, 20, total - 75, total - 5], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (MUSIC.full + (MUSIC.underVoice - MUSIC.full) * duck) * edges
}

function Soundtrack({ lang }: { lang: Lang }) {
  const total = totalFrames(lang)
  const spans = speechSpans(lang)
  return (
    <>
      <Html5Audio src={staticFile('audio/music.wav')} volume={(f) => musicVolume(f, spans, total)} />
      {layout(lang).map(({ scene, start }) => {
        const n = NARRATION[lang][scene.id]
        return n ? (
          <Sequence key={`v-${scene.id}`} from={start + SPEECH_DELAY} layout="none" name={`voz ${scene.id}`}>
            <Html5Audio src={staticFile(n.file)} />
          </Sequence>
        ) : null
      })}
      {soundEvents(lang).map((e, i) => (
        <Sequence key={`s-${i}`} from={e.at} durationInFrames={SFX_LENGTH[e.kind]} layout="none" name={e.kind}>
          <Html5Audio src={staticFile(`audio/sfx/${e.kind}.wav`)} volume={SFX_VOLUME[e.kind]} />
        </Sequence>
      ))}
    </>
  )
}

export const Video = ({ lang }: { lang: Lang }) => (
  <AbsoluteFill style={{ fontFamily, background: C.deep }}>
    <TransitionSeries>
      {layout(lang).map(({ scene, frames }, i) => (
        <Fragment key={scene.id}>
          {i > 0 && <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION })} />}
          <TransitionSeries.Sequence durationInFrames={frames}>
            <Render scene={scene} lang={lang} />
          </TransitionSeries.Sequence>
        </Fragment>
      ))}
    </TransitionSeries>
    <Soundtrack lang={lang} />
  </AbsoluteFill>
)
