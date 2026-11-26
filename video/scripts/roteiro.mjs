/** Gera ROTEIRO.md (português) e SCRIPT.md (inglês) a partir de src/script.ts e das capturas. */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(import.meta.dirname, '..')
const { tsImport } = await import(pathToFileURL(path.resolve(root, '../node_modules/tsx/dist/esm/api/index.mjs')).href)
const load = (p) => tsImport(pathToFileURL(path.join(root, p)).href, import.meta.url)
const { SCENES, CHAPTERS } = await load('src/script.ts')
const { buildPlan, FPS, seconds: frames } = await load('src/timeline.ts')

const TRANSITION = 8
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

for (const [lang, file, words] of [
  ['pt', 'ROTEIRO.md', { title: 'Roteiro da apresentação — Amazon Trade', duration: 'Duração', story: 'A história segue a jornada: entrada → cadastro → exportador → importador → pedido → operação.', note: 'Gerado de `src/script.ts` (`npm run script`). O vídeo não tem áudio: use as falas abaixo para a locução.', voice: 'Locução', screen: 'Na tela', page: 'tela' }],
  ['en', 'SCRIPT.md', { title: 'Presentation script — Amazon Trade', duration: 'Length', story: 'The story follows the journey: intake → registration → exporter → importer → order → operations.', note: 'Generated from `src/script.ts` (`npm run script`). The video has no audio: use the lines below for the voice-over.', voice: 'Voice-over', screen: 'On screen', page: 'page' }],
]) {
  const shots = JSON.parse(readFileSync(path.join(root, `src/shots/${lang}.json`), 'utf8'))
  let t = 0
  const blocks = SCENES.map((s, i) => {
    const seconds = s.type === 'screen' ? buildPlan(s, shots).frames / FPS : frames(s.seconds) / FPS
    const start = t
    t += seconds - TRANSITION / FPS
    const title = s.type === 'cover' || s.type === 'end' ? `${s.title[lang]} ${s.highlight[lang]}` : s.title[lang]
    const list = s.type === 'screen' ? s.bullets.map((b) => b[lang]) : s.type === 'actors' ? s.actors.map((a) => `${a.name[lang]}: ${a.text[lang]}`) : s.type === 'path' ? s.stages.map((x) => `${x.name[lang]} — ${x.text[lang]}`) : s.type === 'end' ? s.lines.map((l) => l[lang]) : [s.subtitle[lang]]
    const chapter = 'chapter' in s ? `${CHAPTERS[s.chapter][lang]} · ` : ''
    return `### ${i + 1}. ${chapter}${title}\n\n**${clock(start)} – ${clock(start + seconds)}**${s.type === 'screen' ? ` · ${words.page} \`${s.url}\`` : ''}\n\n**${words.voice}:** ${s.narration[lang]}\n\n**${words.screen}:**\n${list.map((x) => `- ${x}`).join('\n')}\n`
  })
  const total = clock(t + TRANSITION / FPS)
  writeFileSync(path.join(root, file), `# ${words.title}\n\n${words.duration}: **${total}** · 1920×1080. ${words.story}\n\n> ${words.note}\n\n${blocks.join('\n')}`)
  console.log(`${file} (${total})`)
}
