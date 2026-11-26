const path = require('node:path')

/** @type {import('next').NextConfig} */
const API_INTERNAL_URL = process.env.API_INTERNAL_URL || 'http://localhost:4000'

module.exports = {
  poweredByHeader: false,
  reactStrictMode: true,
  // build enxuto para container (server.js + só o que é necessário); no Render usamos `next start`
  output: process.env.RENDER ? undefined : 'standalone',
  // monorepo: o rastreio de arquivos parte da raiz do repositório
  experimental: { outputFileTracingRoot: path.join(__dirname, '../../') },
  // o pacote compartilhado é consumido como TypeScript de origem
  transpilePackages: ['@amazon-trade/shared'],
  // mesmo domínio para o navegador => cookies httpOnly sem CORS
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_INTERNAL_URL}/:path*` }]
  },
}
