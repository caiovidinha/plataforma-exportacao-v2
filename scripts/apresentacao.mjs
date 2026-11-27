/**
 * Sobe a plataforma 100% local, em modo produção, acessível por outros computadores da mesma rede.
 *
 *   node scripts/apresentacao.mjs            # usa o build existente (compila só se faltar)
 *   node scripts/apresentacao.mjs --build    # recompila API e web antes de subir
 *   node scripts/apresentacao.mjs --reset    # apaga o banco da apresentação e semeia de novo
 *
 * Banco: PGlite em .data/apresentacao (persiste entre execuções). Na primeira vez roda o seed completo e troca os
 * parceiros simulados por parceiros fictícios em modo manual (mesmo ajuste do vídeo), sem selos de "sandbox"/"amostra".
 * A web fica na porta 3000 e encaminha /api para a API (porta 4100, só local). Ctrl+C encerra tudo.
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import path from 'node:path'

const repo = path.resolve(import.meta.dirname, '..')
const apiDir = path.join(repo, 'apps/api')
const webDir = path.join(repo, 'apps/web')
const dataDir = path.join(repo, '.data/apresentacao')
const WEB_PORT = 3000
const API_PORT = 4100
const PASSWORD = 'AmazonTrade#2026'
const args = process.argv.slice(2)

const lanIps = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
  .map((i) => i.address)
  .sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')))
const host = lanIps[0] ?? 'localhost'
const WEB = `http://${host}:${WEB_PORT}`

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const step = (cmd, cmdArgs, opts) => {
  const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: process.platform === 'win32', ...opts })
  if (r.status !== 0) throw new Error(`falhou: ${cmd} ${cmdArgs.join(' ')}`)
}

// build: a URL interna da API entra no build da web (rewrite de /api)
const builtFor = path.join(webDir, '.next/routes-manifest.json')
const webBuiltForPort = existsSync(builtFor) && readFileSync(builtFor, 'utf8').includes(`localhost:${API_PORT}/`)
if (args.includes('--build') || !existsSync(path.join(apiDir, 'dist/server.js'))) {
  console.log('> compilando API…')
  step(npm, ['run', 'build', '-w', '@amazon-trade/api'], { cwd: repo })
}
if (args.includes('--build') || !webBuiltForPort) {
  console.log('> compilando web…')
  step(npm, ['run', 'build', '-w', '@amazon-trade/web'], { cwd: repo, env: { ...process.env, NODE_ENV: 'production', RENDER: 'true', API_INTERNAL_URL: `http://localhost:${API_PORT}` } })
}

if (args.includes('--reset')) rmSync(dataDir, { recursive: true, force: true })
const fresh = !existsSync(path.join(dataDir, 'secrets.json'))
mkdirSync(dataDir, { recursive: true })
const secretsFile = path.join(dataDir, 'secrets.json')
if (fresh) writeFileSync(secretsFile, JSON.stringify({ JWT_SECRET: randomBytes(32).toString('base64'), SECRETS_MASTER_KEY: randomBytes(32).toString('base64') }))
const secrets = JSON.parse(readFileSync(secretsFile, 'utf8'))

const env = {
  ...process.env,
  ...secrets,
  NODE_ENV: 'production',
  DB_DRIVER: 'pglite',
  PGLITE_DATA_DIR: path.join(dataDir, 'pglite'),
  STORAGE_DRIVER: 'db',
  PORT: String(API_PORT),
  API_HOST: '127.0.0.1',
  WEB_ORIGIN: WEB,
  PUBLIC_API_URL: `${WEB}/api`,
  COOKIE_SECURE: 'false',
  MAIL_DRIVER: 'console',
  SEED_PROFILE: 'full',
  ALLOW_SANDBOX: 'true',
  SEED_DEMO_PASSWORD: PASSWORD,
  TRADE_LEGAL_NAME: 'Amazon Trade',
  VIDEO_LANG: 'pt',
}
delete env.API_PORT

if (fresh) {
  console.log('> preparando banco da apresentação…')
  step(process.execPath, ['dist/db/seed.js'], { cwd: apiDir, env, shell: false })
  step(process.execPath, [path.join(repo, 'node_modules/tsx/dist/cli.mjs'), path.join(repo, 'video/scripts/demo-prep.ts')], { cwd: apiDir, env, shell: false })
}

const children = [
  spawn(process.execPath, ['dist/server.js'], { cwd: apiDir, env, stdio: ['ignore', 'ignore', 'inherit'] }),
  spawn(process.execPath, [path.join(repo, 'node_modules/next/dist/bin/next'), 'start', '-H', '0.0.0.0', '-p', String(WEB_PORT)], {
    cwd: webDir,
    env: { ...process.env, NODE_ENV: 'production', RENDER: 'true' },
    stdio: ['ignore', 'ignore', 'inherit'],
  }),
]
const stop = () => {
  for (const c of children) c.kill()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
for (const c of children) c.on('exit', (code) => code && console.error(`processo saiu com código ${code}`))

const ready = async (url) => {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`não respondeu: ${url}`)
}
await ready(`http://localhost:${API_PORT}/health`)
await ready(`http://localhost:${WEB_PORT}/login`)

const accounts = [
  ['Exportador', 'exportador@demo.local'],
  ['Importador', 'importador@demo.local'],
  ['Admin', 'admin@amazontrade.local'],
  ['Operações', 'ops@amazontrade.local'],
  ['Compliance', 'compliance@amazontrade.local'],
]
console.log(`
Amazon Trade no ar (Ctrl+C para encerrar)

  Neste computador:  http://localhost:${WEB_PORT}
  Outros na rede:    ${lanIps.map((ip) => `http://${ip}:${WEB_PORT}`).join('   ') || '(sem rede local)'}

  Pré-cadastro:      ${WEB}/pre-cadastro
  Login:             ${WEB}/login

  Contas (senha ${PASSWORD}):
${accounts.map(([r, e]) => `    ${r.padEnd(11)} ${e}`).join('\n')}
`)
