import { getLocales } from 'expo-localization'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { storage } from './storage'

export type Lang = 'pt' | 'en' | 'es'
export const LANGS: Lang[] = ['pt', 'en', 'es']

const pt = {
  'login.title': "Acompanhe suas exportações",
  'login.subtitle': "Cada etapa do embarque, do negócio ao pagamento, com documentos e navio em tempo real.",
  'login.email': "E-mail",
  'login.password': "Senha",
  'login.submit': "Entrar",
  'login.error': "E-mail ou senha incorretos.",
  'login.locked': "Conta bloqueada temporariamente. Tente mais tarde.",
  'login.noCompany': "O app é para contas de exportador ou importador.",
  'login.network': "Sem conexão com a Amazon Trade. Verifique a internet.",
  'login.help': "Use o mesmo acesso da plataforma amazontrade.com.br.",
  'login.demo': "Ver demonstração",
  'login.demoHint': "Entre como uma exportadora de exemplo, sem precisar de conta.",
  'mine.demo': "Demonstração",
  'mine.title': "Meus embarques",
  'mine.search': "Buscar por código, número ou produto",
  'mine.empty': "Nenhum embarque por aqui ainda. Eles aparecem quando um pedido é confirmado.",
  'mine.noResults': "Nenhum embarque encontrado para essa busca.",
  'mine.count': "{n} embarques",
  'mine.countOne': "1 embarque",
  'mine.logout': "Sair",
  'mine.inProgress': "Em andamento",
  'mine.done': "Concluídos",
  'track.error': "Não foi possível carregar agora. Puxe para atualizar.",
  'track.progress': "{n}% concluído",
  'track.stages': "Etapas",
  'track.history': "Histórico",
  'track.vessel': "Navio",
  'track.vesselEmpty': "Os dados do navio aparecem quando a reserva for confirmada.",
  'track.etd': "Saída prevista",
  'track.eta': "Chegada prevista",
  'track.container': "Contêiner",
  'track.bl': "BL",
  'track.documents': "Documentos",
  'track.documentsEmpty': "Os documentos aparecem aqui conforme cada etapa é concluída.",
  'track.updated': "Atualizado {when}",
  'track.tasks': "{done} de {total} tarefas",
  'track.parties': "Exportador e importador",
  'status.IN_PROGRESS': "Em andamento",
  'status.COMPLETED': "Concluído",
  'status.DISPUTE': "Em análise",
  'status.CANCELLED': "Encerrado",
  'state.done': "Concluída",
  'state.current': "Em andamento",
  'state.upcoming': "Próxima",
  'common.back': "Voltar",
  'common.retry': "Tentar de novo",
}
type Key = keyof typeof pt

const en: Record<Key, string> = {
  'login.title': "Follow your exports",
  'login.subtitle': "Every shipment stage, from deal to payment, with documents and vessel in real time.",
  'login.email': "Email",
  'login.password': "Password",
  'login.submit': "Sign in",
  'login.error': "Wrong email or password.",
  'login.locked': "Account temporarily locked. Try again later.",
  'login.noCompany': "The app is for exporter or importer accounts.",
  'login.network': "Can't reach Amazon Trade. Check your connection.",
  'login.help': "Use the same login as the amazontrade.com.br platform.",
  'login.demo': "Try the demo",
  'login.demoHint': "Explore as a sample exporter, no account needed.",
  'mine.demo': "Demo",
  'mine.title': "My shipments",
  'mine.search': "Search by code, number or product",
  'mine.empty': "No shipments yet. They show up once an order is confirmed.",
  'mine.noResults': "No shipments match this search.",
  'mine.count': "{n} shipments",
  'mine.countOne': "1 shipment",
  'mine.logout': "Sign out",
  'mine.inProgress': "In progress",
  'mine.done': "Completed",
  'track.error': "Couldn't load right now. Pull to refresh.",
  'track.progress': "{n}% complete",
  'track.stages': "Stages",
  'track.history': "History",
  'track.vessel': "Vessel",
  'track.vesselEmpty': "Vessel details appear once the booking is confirmed.",
  'track.etd': "Estimated departure",
  'track.eta': "Estimated arrival",
  'track.container': "Container",
  'track.bl': "BL",
  'track.documents': "Documents",
  'track.documentsEmpty': "Documents show up here as each stage is completed.",
  'track.updated': "Updated {when}",
  'track.tasks': "{done} of {total} tasks",
  'track.parties': "Exporter and importer",
  'status.IN_PROGRESS': "In progress",
  'status.COMPLETED': "Completed",
  'status.DISPUTE': "Under review",
  'status.CANCELLED': "Closed",
  'state.done': "Done",
  'state.current': "In progress",
  'state.upcoming': "Next",
  'common.back': "Back",
  'common.retry': "Try again",
}

const es: Record<Key, string> = {
  'login.title': "Siga sus exportaciones",
  'login.subtitle': "Cada etapa del embarque, del negocio al pago, con documentos y buque en tiempo real.",
  'login.email': "Correo",
  'login.password': "Contraseña",
  'login.submit': "Ingresar",
  'login.error': "Correo o contraseña incorrectos.",
  'login.locked': "Cuenta bloqueada temporalmente. Inténtelo más tarde.",
  'login.noCompany': "La app es para cuentas de exportador o importador.",
  'login.network': "Sin conexión con Amazon Trade. Verifique su internet.",
  'login.help': "Use el mismo acceso de la plataforma amazontrade.com.br.",
  'login.demo': "Ver demostración",
  'login.demoHint': "Entre como un exportador de ejemplo, sin necesidad de cuenta.",
  'mine.demo': "Demostración",
  'mine.title': "Mis embarques",
  'mine.search': "Buscar por código, número o producto",
  'mine.empty': "Aún no hay embarques. Aparecen cuando se confirma un pedido.",
  'mine.noResults': "Ningún embarque coincide con la búsqueda.",
  'mine.count': "{n} embarques",
  'mine.countOne': "1 embarque",
  'mine.logout': "Salir",
  'mine.inProgress': "En curso",
  'mine.done': "Concluidos",
  'track.error': "No se pudo cargar ahora. Deslice para actualizar.",
  'track.progress': "{n}% completado",
  'track.stages': "Etapas",
  'track.history': "Historial",
  'track.vessel': "Buque",
  'track.vesselEmpty': "Los datos del buque aparecen cuando se confirme la reserva.",
  'track.etd': "Salida prevista",
  'track.eta': "Llegada prevista",
  'track.container': "Contenedor",
  'track.bl': "BL",
  'track.documents': "Documentos",
  'track.documentsEmpty': "Los documentos aparecen aquí a medida que se completa cada etapa.",
  'track.updated': "Actualizado {when}",
  'track.tasks': "{done} de {total} tareas",
  'track.parties': "Exportador e importador",
  'status.IN_PROGRESS': "En curso",
  'status.COMPLETED': "Concluido",
  'status.DISPUTE': "En análisis",
  'status.CANCELLED': "Cerrado",
  'state.done': "Completada",
  'state.current': "En curso",
  'state.upcoming': "Siguiente",
  'common.back': "Volver",
  'common.retry': "Reintentar",
}

const DICTS: Record<Lang, Record<Key, string>> = { pt, en, es }
export const INTL: Record<Lang, string> = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' }

type Unit = 'm' | 'h' | 'd'
const REL: Record<Lang, { now: string; yesterday: string; ago: (n: number, u: Unit) => string }> = {
  pt: { now: 'agora', yesterday: 'ontem', ago: (n, u) => `há ${n} ${u === 'm' ? (n === 1 ? 'minuto' : 'minutos') : u === 'h' ? (n === 1 ? 'hora' : 'horas') : 'dias'}` },
  en: { now: 'just now', yesterday: 'yesterday', ago: (n, u) => `${n} ${u === 'm' ? (n === 1 ? 'minute' : 'minutes') : u === 'h' ? (n === 1 ? 'hour' : 'hours') : 'days'} ago` },
  es: { now: 'ahora', yesterday: 'ayer', ago: (n, u) => `hace ${n} ${u === 'm' ? (n === 1 ? 'minuto' : 'minutos') : u === 'h' ? (n === 1 ? 'hora' : 'horas') : 'días'}` },
}

function deviceLang(): Lang {
  const code = getLocales()[0]?.languageCode
  return code === 'en' || code === 'es' ? code : 'pt'
}

interface I18n {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: Key, vars?: Record<string, string | number>) => string
  date: (iso: string | null | undefined, withTime?: boolean) => string
  relative: (iso: string) => string
}
const Ctx = createContext<I18n | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLang)
  useEffect(() => {
    storage.get('lang').then((v) => {
      if (v === 'pt' || v === 'en' || v === 'es') setLangState(v)
    })
  }, [])
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    void storage.set('lang', l)
  }, [])
  const value = useMemo<I18n>(() => {
    const t = (key: Key, vars?: Record<string, string | number>) => {
      let s = DICTS[lang][key] ?? pt[key]
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v))
      return s
    }
    const date = (iso: string | null | undefined, withTime = false) => {
      if (!iso) return '—'
      const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
      return d.toLocaleDateString(INTL[lang], { day: '2-digit', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) })
    }
    // sem Intl.RelativeTimeFormat: o Hermes (motor JS do app no Android/iOS) não implementa
    const relative = (iso: string) => {
      const diff = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
      if (diff < 60) return REL[lang].now
      const [n, unit] = diff < 3600 ? [Math.round(diff / 60), 'm'] : diff < 86400 ? [Math.round(diff / 3600), 'h'] : [Math.round(diff / 86400), 'd']
      if (unit === 'd' && n === 1) return REL[lang].yesterday
      return REL[lang].ago(n, unit as 'm' | 'h' | 'd')
    }
    return { lang, setLang, t, date, relative }
  }, [lang, setLang])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useI18n() {
  const v = useContext(Ctx)
  if (!v) throw new Error('I18nProvider ausente')
  return v
}
