import { linearTiming, TransitionSeries } from '@remotion/transitions'
import { fade } from '@remotion/transitions/fade'
import { Fragment } from 'react'
import { AbsoluteFill } from 'remotion'
import { Actors, Cover, End, PathScene, ScreenScene } from './scenes'
import { SCENES, type Scene } from './script'
import { C, fontFamily, FPS, TRANSITION } from './theme'

export const sceneFrames = (s: Scene) => Math.round(s.seconds * FPS)
export const totalFrames = SCENES.reduce((sum, s) => sum + sceneFrames(s), 0) - TRANSITION * (SCENES.length - 1)

function Render({ scene }: { scene: Scene }) {
  switch (scene.type) {
    case 'cover':
      return <Cover scene={scene} />
    case 'actors':
      return <Actors scene={scene} />
    case 'screen':
      return <ScreenScene scene={scene} />
    case 'path':
      return <PathScene scene={scene} />
    case 'end':
      return <End scene={scene} />
  }
}

export const Video = () => (
  <AbsoluteFill style={{ fontFamily, background: C.deep }}>
    <TransitionSeries>
      {SCENES.map((scene, i) => (
        <Fragment key={scene.id}>
          {i > 0 && <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION })} />}
          <TransitionSeries.Sequence durationInFrames={sceneFrames(scene)}>
            <Render scene={scene} />
          </TransitionSeries.Sequence>
        </Fragment>
      ))}
    </TransitionSeries>
  </AbsoluteFill>
)
