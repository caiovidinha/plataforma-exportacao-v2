import type { Tracking } from './api'
import data from '../demo/data.json'

/**
 * Demonstração do app: uma exportadora de exemplo com embarques em todas as etapas, sem servidor e sem nada
 * mudando sozinho. Os dados vêm da demonstração da plataforma (`src/demo/data.json`); as datas ficam
 * guardadas como deslocamentos ("@<ms>" a partir de agora, "#<dias>" para ETD/ETA) e são montadas na hora,
 * para os embarques parecerem sempre recentes. Os PDFs de exemplo ficam no site (`/app-demo/`).
 */
type Lang = 'pt' | 'en' | 'es'
type Raw = Record<Lang, unknown>

const DOCS_URL = 'https://amazontrade.com.br/app-demo/'

export const demoUser = data.user

function materialize<T>(value: T, now: number): T {
  if (typeof value === 'string') {
    if (/^@-?\d+$/.test(value)) return new Date(now + Number(value.slice(1))).toISOString() as T
    if (/^#-?\d+$/.test(value)) return new Date(now + Number(value.slice(1)) * 86_400_000).toISOString().slice(0, 10) as T
    return value
  }
  if (Array.isArray(value)) return value.map((v) => materialize(v, now)) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, materialize(v, now)])) as T
  return value
}

const all = (lang: Lang) => {
  const now = Date.now()
  return (data.shipments as Raw[]).map((s) => materialize(s[lang] as Tracking, now))
}

/** Responde às mesmas rotas que o app usa na API (`/track/...`), com os dados de exemplo. */
export async function demoRequest<T>(path: string): Promise<T> {
  const [pathname, query = ''] = path.split('?')
  const asked = /(?:^|&)lang=(pt|en|es)(?:&|$)/.exec(query)?.[1]
  const lang = (asked ?? 'pt') as Lang
  const parts = pathname.split('/').filter(Boolean)
  if (pathname === '/track/mine') {
    return all(lang).map(({ documents: _documents, ...item }) => item) as T
  }
  if (parts[0] === 'track' && parts[1] === 'shipments' && parts[2]) {
    const shipment = all(lang).find((s) => s.shipmentId === parts[2])
    if (shipment && parts.length === 3) return shipment as T
    const doc = shipment?.documents?.find((d) => d.id === parts[4])
    if (doc && parts[3] === 'documents' && parts[5] === 'link') return { url: DOCS_URL + encodeURIComponent(doc.fileName) } as T
  }
  throw new Error(`demo: rota sem dados (${pathname})`)
}
