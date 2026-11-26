/** Gera o ROTEIRO.md a partir de src/script.ts. */
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(import.meta.dirname, '..')
const { tsImport } = await import(pathToFileURL(path.resolve(root, '../node_modules/tsx/dist/esm/api/index.mjs')).href)
const { SCENES, CHAPTERS } = await tsImport(pathToFileURL(path.join(root, 'src/script.ts')).href, import.meta.url)

const FADE = 14 / 30
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
let t = 0
const blocks = SCENES.map((s, i) => {
  const start = t
  t += s.seconds - FADE
  const title = s.type === 'cover' || s.type === 'end' ? `${s.title} ${s.highlight}` : s.title
  const onScreen = s.type === 'screen' ? s.bullets : s.type === 'actors' ? s.actors.map((a) => `${a.name}: ${a.text}`) : s.type === 'path' ? s.stages.map((x) => `${x.name} — ${x.text}`) : s.type === 'end' ? s.lines : [s.subtitle]
  const chapter = 'chapter' in s ? `${CHAPTERS[s.chapter]} · ` : ''
  return `### ${i + 1}. ${chapter}${title}\n\n**${clock(start)} – ${clock(start + s.seconds)}**${s.type === 'screen' ? ` · tela \`${s.url}\`` : ''}\n\n**Locução:** ${s.narration}\n\n**Na tela:**\n${onScreen.map((x) => `- ${x}`).join('\n')}\n`
})
const total = clock(t + FADE)
writeFileSync(
  path.join(root, 'ROTEIRO.md'),
  `# Roteiro da apresentação — Amazon Trade\n\nDuração: **${total}** · 1920×1080 · português. A história segue a jornada: entrada → cadastro → exportador → importador → pedido → operação.\n\n> Gerado de \`src/script.ts\` (\`node scripts/roteiro.mjs\`). O vídeo não tem áudio: use as falas abaixo para a locução.\n\n${blocks.join('\n')}`,
)
console.log(`ROTEIRO.md (${total})`)
