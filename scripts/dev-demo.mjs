#!/usr/bin/env node
/**
 * Ambiente local com o MODO DEMONSTRAÇÃO ligado (igual ao staging), sem mexer no banco de desenvolvimento:
 * banco próprio em .data/demo-dev (PGlite), API na 4200 e site na 3200.
 *
 *   node scripts/dev-demo.mjs          → sobe API + site (seed completo na primeira vez)
 *   node scripts/dev-demo.mjs --reset  → apaga o banco de demonstração antes
 *
 * Depois: http://localhost:3200/?demo
 */
import { spawn } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const dataDir = path.join(root, '.data', 'demo-dev')
if (process.argv.includes('--reset') && existsSync(dataDir)) rmSync(dataDir, { recursive: true, force: true })

const env = {
  ...process.env,
  NODE_ENV: 'development',
  DB_DRIVER: 'pglite',
  PGLITE_DATA_DIR: path.join(dataDir, 'pglite'),
  STORAGE_DRIVER: 'local',
  STORAGE_LOCAL_DIR: path.join(dataDir, 'storage'),
  API_PORT: '4200',
  WEB_ORIGIN: 'http://localhost:3200,http://localhost:8081',
  PUBLIC_API_URL: 'http://localhost:3200/api',
  MAIL_DRIVER: 'console',
  SEED_PROFILE: 'full',
  ALLOW_SANDBOX: 'true',
  DEMO_MODE: 'true',
  INTEGRATION_WORKER_INTERVAL_MS: '1500',
  API_INTERNAL_URL: 'http://localhost:4200',
}

const run = (args, opts = {}) =>
  new Promise((resolve, reject) => {
    const p = spawn('npm', args, { cwd: root, env, stdio: 'inherit', shell: true, ...opts })
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${args.join(' ')} saiu com ${code}`))))
  })

await run(['run', 'db:seed', '-w', '@amazon-trade/api'])
const api = spawn('npm', ['run', 'dev', '-w', '@amazon-trade/api'], { cwd: root, env, stdio: 'inherit', shell: true })
const web = spawn('npx', ['next', 'dev', '-p', '3200'], { cwd: path.join(root, 'apps', 'web'), env, stdio: 'inherit', shell: true })
const stop = () => {
  api.kill()
  web.kill()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
