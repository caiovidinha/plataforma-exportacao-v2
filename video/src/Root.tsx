import { Composition } from 'remotion'
import { FPS } from './timeline'
import { totalFrames, Video } from './Video'

export const Root = () => (
  <>
    <Composition id="Apresentacao-PT" component={Video} defaultProps={{ lang: 'pt' as const }} durationInFrames={totalFrames('pt')} fps={FPS} width={1920} height={1080} />
    <Composition id="Presentation-EN" component={Video} defaultProps={{ lang: 'en' as const }} durationInFrames={totalFrames('en')} fps={FPS} width={1920} height={1080} />
  </>
)
