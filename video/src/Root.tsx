import { Composition } from 'remotion'
import { FPS } from './theme'
import { totalFrames, Video } from './Video'

export const Root = () => <Composition id="Apresentacao" component={Video} durationInFrames={totalFrames} fps={FPS} width={1920} height={1080} />
