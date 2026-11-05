import { defineConfig } from 'tsup'

/** Bundle de produção: server + seed. O pacote compartilhado (TS de origem) é embutido; demais dependências ficam externas. */
export default defineConfig({
  entry: ['src/server.ts', 'src/db/seed.ts'],
  format: ['esm'],
  target: 'node20',
  clean: true,
  noExternal: ['@amazon-trade/shared'],
})
