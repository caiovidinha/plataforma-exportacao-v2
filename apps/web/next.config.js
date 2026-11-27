const path = require('node:path')

/** Aceita o endereço da API escrito de formas comuns: sem https://, com barra no final ou com /api. */
function normalizeApiUrl(raw) {
  let url = raw.trim().replace(/\/+$/, '').replace(/\/api$/, '')
  if (!/^https?:\/\//.test(url)) url = `${/^(localhost|127\.0\.0\.1)(:|$)/.test(url) ? 'http' : 'https'}://${url}`
  return url
}
const API_INTERNAL_URL = normalizeApiUrl(process.env.API_INTERNAL_URL || 'http://localhost:4000')
const hosted = Boolean(process.env.VERCEL || process.env.RENDER)

/** @type {(phase: string) => import('next').NextConfig} */
module.exports = (phase) => {
  // em hospedagem, o proxy /api precisa apontar para a API pública; é lido no BUILD (sem ele o site sobe quebrado)
  if (phase === 'phase-production-build' && hosted && !process.env.API_INTERNAL_URL) {
    throw new Error('Defina API_INTERNAL_URL (URL pública da API, ex.: https://amazon-trade-api.onrender.com) antes do build.')
  }
  return {
    poweredByHeader: false,
    reactStrictMode: true,
    // build enxuto para container (server.js + só o que é necessário); Vercel e Render usam o build padrão
    output: hosted ? undefined : 'standalone',
    // monorepo: o rastreio de arquivos parte da raiz do repositório
    experimental: { outputFileTracingRoot: path.join(__dirname, '../../') },
    // o pacote compartilhado é consumido como TypeScript de origem
    transpilePackages: ['@amazon-trade/shared'],
    // mesmo domínio para o navegador => cookies httpOnly sem CORS
    async rewrites() {
      return [{ source: '/api/:path*', destination: `${API_INTERNAL_URL}/:path*` }]
    },
  }
}
