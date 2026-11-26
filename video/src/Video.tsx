import { linearTiming, TransitionSeries } from '@remotion/transitions'
import { fade } from '@remotion/transitions/fade'
import { Fragment } from 'react'
import { AbsoluteFill } from 'remotion'
import { Actors, Cover, End, PathScene, ScreenScene } from './scenes'
import { SCENES, type Lang, type Scene } from './script'
import en from './shots/en.json'
import pt from './shots/pt.json'
import { C, fontFamily, TRANSITION } from './theme'
import { buildPlan, seconds, type Shots } from './timeline'

export const SHOTS = { pt, en } as unknown as Record<Lang, Shots>

export const sceneFrames = (s: Scene, lang: Lang) => (s.type === 'screen' ? buildPlan(s, SHOTS[lang]).frames : seconds(s.seconds))
export const totalFrames = (lang: Lang) => SCENES.reduce((sum, s) => sum + sceneFrames(s, lang), 0) - TRANSITION * (SCENES.length - 1)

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

export const Video = ({ lang }: { lang: Lang }) => (
  <AbsoluteFill style={{ fontFamily, background: C.deep }}>
    <TransitionSeries>
      {SCENES.map((scene, i) => (
        <Fragment key={scene.id}>
          {i > 0 && <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION })} />}
          <TransitionSeries.Sequence durationInFrames={sceneFrames(scene, lang)}>
            <Render scene={scene} lang={lang} />
          </TransitionSeries.Sequence>
        </Fragment>
      ))}
    </TransitionSeries>
  </AbsoluteFill>
)
