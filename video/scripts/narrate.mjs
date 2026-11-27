/**
 * Gera a narração de cada cena a partir de `narration` em src/script.ts.
 *
 *   node scripts/narrate.mjs                    ElevenLabs (padrão) — pt e en
 *   node scripts/narrate.mjs --lang pt          só um idioma
 *   node scripts/narrate.mjs --voices           lista as vozes da sua conta ElevenLabs (id, nome, sotaque)
 *   node scripts/narrate.mjs --provider windows prévia offline com as vozes do Windows (só para testar o tempo)
 *
 * ElevenLabs: chave em ELEVENLABS_API_KEY (variável de ambiente ou video/.env, que não vai para o git).
 * Vozes: ELEVENLABS_VOICE_PT / ELEVENLABS_VOICE_EN (ids). Modelo: ELEVENLABS_MODEL (padrão eleven_multilingual_v2).
 *
 * Saída: narration-cache/<idioma>/<cena>.(mp3|wav) — o áudio original (é o que custa créditos: fica no git);
 *        public/audio/narration/<idioma>/<cena>.mp3 — normalizado a -16 LUFS (padrão de vídeo na internet);
 *        src/audio/<idioma>.json ({ cena: { file, seconds, hash } }).
 * Cenas cujo texto, voz e ajustes não mudaram são puladas (não gasta créditos de novo).
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : undefined
}

// .env do vídeo e o da raiz do repositório (só as variáveis ELEVEN*); nenhum dos dois vai para o git
for (const envFile of [path.join(root, '.env'), path.join(root, '../.env')]) {
  if (!existsSync(envFile)) continue
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(ELEVEN[A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}
process.env.ELEVENLABS_API_KEY ??= process.env.ELEVEN_LABS ?? process.env.ELEVEN_LABS_API_KEY

const provider = flag('provider') ?? 'elevenlabs'
const langs = flag('lang') ? [flag('lang')] : ['pt', 'en']
const KEY = process.env.ELEVENLABS_API_KEY
const API = 'https://api.elevenlabs.io/v1'

if (provider === 'elevenlabs' && !KEY) {
  console.error('Defina ELEVENLABS_API_KEY (variável de ambiente ou video/.env).')
  process.exit(1)
}

if (flag('voices')) {
  const res = await fetch(`${API}/voices`, { headers: { 'xi-api-key': KEY } })
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`)
  const { voices } = await res.json()
  for (const v of voices) console.log(`${v.voice_id}  ${v.name.padEnd(28)} ${[v.labels?.accent, v.labels?.gender, v.labels?.age, v.labels?.description ?? v.labels?.use_case].filter(Boolean).join(' · ')}`)
} else await main()

async function main() {

const { tsImport } = await import(pathToFileURL(path.resolve(root, '../node_modules/tsx/dist/esm/api/index.mjs')).href)
const { SCENES } = await tsImport(pathToFileURL(path.join(root, 'src/script.ts')).href, import.meta.url)

const MODEL = process.env.ELEVENLABS_MODEL ?? 'eleven_multilingual_v2'
// PT: "Will" (biblioteca pública, brasileiro, voz grave e calma); EN: "Eric" (pré-pronta, americano, sereno).
// Troque pelos ids que preferir (--voices lista as da sua conta).
const VOICES = {
  pt: process.env.ELEVENLABS_VOICE_PT ?? 'CstacWqMhJQlnfLPxRG4',
  en: process.env.ELEVENLABS_VOICE_EN ?? 'cjVigY5qzO86Huf0OWal',
}
// ritmo por idioma: a voz em português é mais pausada, então fala 10% mais rápido
const SPEED = { pt: 1.1, en: 1.0 }
const SETTINGS = (lang) => ({ stability: 0.5, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: SPEED[lang] })
const WINDOWS_VOICES = { pt: 'Microsoft Maria Desktop', en: 'Microsoft Zira Desktop' }

const LOUDNESS = 'I=-16:TP=-1.5:LRA=11'
/** Normaliza a fala (duas passadas do loudnorm do ffmpeg que vem com o Remotion) e grava em MP3 mono 48 kHz. */
function normalize(input, output) {
  const ffmpeg = (a) => spawnSync('npx', ['remotion', 'ffmpeg', '-hide_banner', '-y', ...a], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' })
  const probe = ffmpeg(['-i', input, '-af', `loudnorm=${LOUDNESS}:print_format=json`, '-f', 'null', '-'])
  const json = probe.stderr.slice(probe.stderr.lastIndexOf('{'), probe.stderr.lastIndexOf('}') + 1)
  const m = JSON.parse(json)
  const filter = `loudnorm=${LOUDNESS}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
  const r = ffmpeg(['-i', input, '-af', filter, '-ac', '1', '-ar', '48000', '-c:a', 'libmp3lame', '-b:a', '192k', output])
  if (r.status !== 0 || !existsSync(output)) throw new Error(`ffmpeg falhou em ${input}: ${r.stderr.slice(-400)}`)
}

/** Duração de um WAV PCM pelo cabeçalho. */
function wavSeconds(file) {
  const b = readFileSync(file)
  let o = 12
  let byteRate = 0
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4)
    const size = b.readUInt32LE(o + 4)
    if (id === 'fmt ') byteRate = b.readUInt32LE(o + 16)
    if (id === 'data') return size / byteRate
    o += 8 + size + (size % 2)
  }
  throw new Error(`WAV inválido: ${file}`)
}

async function elevenlabs(text, lang, previous, next) {
  const res = await fetch(`${API}/text-to-speech/${VOICES[lang]}/with-timestamps?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: MODEL, voice_settings: SETTINGS(lang), previous_text: previous || undefined, next_text: next || undefined }),
  })
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const body = await res.json()
  const ends = body.alignment?.character_end_times_seconds ?? []
  return { audio: Buffer.from(body.audio_base64, 'base64'), seconds: ends.length ? ends[ends.length - 1] : 0, alignment: body.alignment }
}

function windows(text, lang, file) {
  const tmp = path.join(root, 'out', `.tts-${process.pid}.txt`)
  mkdirSync(path.dirname(tmp), { recursive: true })
  writeFileSync(tmp, text, 'utf8')
  const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice('${WINDOWS_VOICES[lang]}'); $s.Rate = 1; $s.SetOutputToWaveFile('${file.replace(/'/g, "''")}'); $s.Speak([IO.File]::ReadAllText('${tmp.replace(/'/g, "''")}', [Text.Encoding]::UTF8)); $s.Dispose()`
  const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8' })
  rmSync(tmp, { force: true })
  if (r.status !== 0) throw new Error(`voz do Windows falhou: ${r.stderr}`)
  return { seconds: wavSeconds(file) }
}

for (const lang of langs) {
  const dir = path.join(root, 'public/audio/narration', lang)
  const cache = path.join(root, 'narration-cache', lang)
  mkdirSync(dir, { recursive: true })
  mkdirSync(cache, { recursive: true })
  const mapFile = path.join(root, `src/audio/${lang}.json`)
  const old = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')) : {}
  const map = {}
  for (const [i, scene] of SCENES.entries()) {
    const text = scene.narration[lang]
    const voice = provider === 'windows' ? WINDOWS_VOICES[lang] : `${VOICES[lang]}|${MODEL}|${JSON.stringify(SETTINGS(lang))}`
    const hash = createHash('sha1').update(`${provider}|${voice}|${text}`).digest('hex').slice(0, 12)
    const ext = provider === 'windows' ? 'wav' : 'mp3'
    const raw = path.join(cache, `${scene.id}.${ext}`)
    const rel = `audio/narration/${lang}/${scene.id}.mp3`
    const abs = path.join(root, 'public', rel)
    if (old[scene.id]?.hash === hash && existsSync(abs) && existsSync(raw)) {
      map[scene.id] = old[scene.id]
      console.log(`[${lang}] ${scene.id}: sem mudança`)
      continue
    }
    for (const e of ['mp3', 'wav']) rmSync(path.join(cache, `${scene.id}.${e}`), { force: true })
    let seconds
    if (provider === 'windows') seconds = windows(text, lang, raw).seconds
    else {
      const r = await elevenlabs(text, lang, SCENES[i - 1]?.narration[lang], SCENES[i + 1]?.narration[lang])
      writeFileSync(raw, r.audio)
      seconds = r.seconds
    }
    normalize(raw, abs)
    map[scene.id] = { file: rel, seconds: Math.round(seconds * 1000) / 1000, hash }
    console.log(`[${lang}] ${scene.id}: ${seconds.toFixed(2)} s`)
  }
  writeFileSync(mapFile, JSON.stringify(map, null, 2) + '\n')
}
}
