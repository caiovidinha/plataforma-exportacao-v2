#!/usr/bin/env node
/**
 * Gera os ícones e imagens do app a partir dos arquivos OFICIAIS da marca (copiados de apps/web/public/img):
 *   assets/brand/logo-white.png  → wordmark branco
 *   assets/brand/banner.jpg      → foto do banner do site
 * Saída: icon.png, android-icon-*.png, splash-icon.png, favicon.png e brand/login-bg.jpg.
 *   node scripts/icons.mjs
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const Jimp = require('jimp-compact') // vem com o Expo (dependência do @expo/image-utils)

const dir = path.resolve(import.meta.dirname, '..', 'assets')
const GREEN = 0x1b6145ff
const CLEAR = 0x00000000

const logo = await Jimp.read(path.join(dir, 'brand', 'logo-white.png'))

/** Quadrado `size` com o wordmark centralizado ocupando `ratio` da largura. */
async function square(size, ratio, bg) {
  const img = new Jimp(size, size, bg)
  const mark = logo.clone().resize(Math.round(size * ratio), Jimp.AUTO)
  img.composite(mark, Math.round((size - mark.bitmap.width) / 2), Math.round((size - mark.bitmap.height) / 2))
  return img
}

const out = async (img, name) => {
  await img.writeAsync(path.join(dir, name))
  console.log(`[icons] ${name}`)
}

await out(await square(1024, 0.78, GREEN), 'icon.png') // iOS (a Apple arredonda os cantos)
await out(new Jimp(512, 512, GREEN), 'android-icon-background.png')
await out(await square(1024, 0.58, CLEAR), 'android-icon-foreground.png') // dentro da área segura de 66%
await out(await square(1024, 0.58, CLEAR), 'android-icon-monochrome.png')
await out(await square(1024, 0.9, CLEAR), 'splash-icon.png')
await out(await square(48, 0.8, GREEN), 'favicon.png')

// fundo do login: recorte do rio/floresta do banner (sem a faixa de logos de parceiros)
const banner = await Jimp.read(path.join(dir, 'brand', 'banner.jpg'))
await out(banner.clone().crop(180, 0, 820, 560).quality(85), path.join('brand', 'login-bg.jpg'))
