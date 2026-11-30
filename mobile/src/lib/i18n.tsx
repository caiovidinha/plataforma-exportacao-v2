import { getLocales } from 'expo-localization'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { storage } from './storage'

export type Lang = 'pt' | 'en' | 'es'
export const LANGS: Lang[] = ['pt', 'en', 'es']

const pt = {
  'home.title': 'Acompanhe sua exportação',
  'home.subtitle': 'Digite o código de rastreio do embarque para ver cada etapa, do negócio ao pagamento.',
  'home.placeholder': 'AT-XXXX-XXXX',
  'home.track': 'Rastrear',
  'home.saved': 'Embarques salvos',
  'home.savedEmpty': 'Os códigos que você rastrear ficam salvos aqui.',
  'home.account': 'Exportador ou importador?',
  'home.accountText': 'Entre com sua conta Amazon Trade para ver todos os embarques da sua empresa, com documentos.',
  'home.login': 'Entrar',
  'home.myShipments': 'Meus embarques',
  'home.where': 'O código está na página do embarque, na plataforma.',
  'track.notFound': 'Não encontramos esse código. Confira e tente de novo.',
  'track.invalid': 'O código tem o formato AT-XXXX-XXXX.',
  'track.error': 'Não foi possível carregar agora. Puxe para atualizar.',
  'track.progress': '{n}% concluído',
  'track.stages': 'Etapas',
  'track.history': 'Histórico',
  'track.vessel': 'Navio',
  'track.vesselEmpty': 'Os dados do navio aparecem quando a reserva for confirmada.',
  'track.etd': 'Saída prevista',
  'track.eta': 'Chegada prevista',
  'track.container': 'Contêiner',
  'track.bl': 'BL',
  'track.documents': 'Documentos',
  'track.documentsEmpty': 'Os documentos aparecem aqui conforme cada etapa é concluída.',
  'track.updated': 'Atualizado {when}',
  'track.save': 'Salvar',
  'track.saved': 'Salvo',
  'track.tasks': '{done} de {total} tarefas',
  'track.parties': 'Exportador e importador',
  'track.route': 'Rota',
  'track.code': 'Código',
  'status.IN_PROGRESS': 'Em andamento',
  'status.COMPLETED': 'Concluído',
  'status.DISPUTE': 'Em análise',
  'status.CANCELLED': 'Encerrado',
  'state.done': 'Concluída',
  'state.current': 'Em andamento',
  'state.upcoming': 'Próxima',
  'login.title': 'Entrar',
  'login.subtitle': 'Use o mesmo e-mail e senha da plataforma Amazon Trade.',
  'login.email': 'E-mail',
  'login.password': 'Senha',
  'login.submit': 'Entrar',
  'login.error': 'E-mail ou senha incorretos.',
  'login.locked': 'Conta bloqueada temporariamente. Tente mais tarde.',
  'login.noCompany': 'O app é para contas de exportador ou importador.',
  'mine.title': 'Meus embarques',
  'mine.empty': 'Nenhum embarque por aqui ainda. Eles aparecem quando um pedido é confirmado.',
  'mine.logout': 'Sair',
  'common.back': 'Voltar',
  'common.retry': 'Tentar de novo',
  'common.open': 'Abrir',
  'common.remove': 'Remover',
}
type Key = keyof typeof pt

const en: Record<Key, string> = {
  'home.title': 'Track your export',
  'home.subtitle': 'Enter the shipment tracking code to follow every stage, from deal to payment.',
  'home.placeholder': 'AT-XXXX-XXXX',
  'home.track': 'Track',
  'home.saved': 'Saved shipments',
  'home.savedEmpty': 'Codes you track are saved here.',
  'home.account': 'Exporter or importer?',
  'home.accountText': "Sign in with your Amazon Trade account to see all of your company's shipments, with documents.",
  'home.login': 'Sign in',
  'home.myShipments': 'My shipments',
  'home.where': 'The code is on the shipment page, on the platform.',
  'track.notFound': "We couldn't find that code. Check it and try again.",
  'track.invalid': 'Codes look like AT-XXXX-XXXX.',
  'track.error': "Couldn't load right now. Pull to refresh.",
  'track.progress': '{n}% complete',
  'track.stages': 'Stages',
  'track.history': 'History',
  'track.vessel': 'Vessel',
  'track.vesselEmpty': 'Vessel details appear once the booking is confirmed.',
  'track.etd': 'Estimated departure',
  'track.eta': 'Estimated arrival',
  'track.container': 'Container',
  'track.bl': 'BL',
  'track.documents': 'Documents',
  'track.documentsEmpty': 'Documents show up here as each stage is completed.',
  'track.updated': 'Updated {when}',
  'track.save': 'Save',
  'track.saved': 'Saved',
  'track.tasks': '{done} of {total} tasks',
  'track.parties': 'Exporter and importer',
  'track.route': 'Route',
  'track.code': 'Code',
  'status.IN_PROGRESS': 'In progress',
  'status.COMPLETED': 'Completed',
  'status.DISPUTE': 'Under review',
  'status.CANCELLED': 'Closed',
  'state.done': 'Done',
  'state.current': 'In progress',
  'state.upcoming': 'Next',
  'login.title': 'Sign in',
  'login.subtitle': 'Use the same email and password as the Amazon Trade platform.',
  'login.email': 'Email',
  'login.password': 'Password',
  'login.submit': 'Sign in',
  'login.error': 'Wrong email or password.',
  'login.locked': 'Account temporarily locked. Try again later.',
  'login.noCompany': 'The app is for exporter or importer accounts.',
  'mine.title': 'My shipments',
  'mine.empty': 'No shipments yet. They show up once an order is confirmed.',
  'mine.logout': 'Sign out',
  'common.back': 'Back',
  'common.retry': 'Try again',
  'common.open': 'Open',
  'common.remove': 'Remove',
}

const es: Record<Key, string> = {
  'home.title': 'Sigue tu exportación',
  'home.subtitle': 'Escribe el código de seguimiento del embarque para ver cada etapa, del negocio al pago.',
  'home.placeholder': 'AT-XXXX-XXXX',
  'home.track': 'Seguir',
  'home.saved': 'Embarques guardados',
  'home.savedEmpty': 'Los códigos que sigas quedan guardados aquí.',
  'home.account': '¿Exportador o importador?',
  'home.accountText': 'Inicia sesión con tu cuenta Amazon Trade para ver todos los embarques de tu empresa, con documentos.',
  'home.login': 'Iniciar sesión',
  'home.myShipments': 'Mis embarques',
  'home.where': 'El código está en la página del embarque, en la plataforma.',
  'track.notFound': 'No encontramos ese código. Revísalo e inténtalo de nuevo.',
  'track.invalid': 'El código tiene el formato AT-XXXX-XXXX.',
  'track.error': 'No se pudo cargar ahora. Desliza para actualizar.',
  'track.progress': '{n}% completado',
  'track.stages': 'Etapas',
  'track.history': 'Historial',
  'track.vessel': 'Buque',
  'track.vesselEmpty': 'Los datos del buque aparecen cuando se confirme la reserva.',
  'track.etd': 'Salida prevista',
  'track.eta': 'Llegada prevista',
  'track.container': 'Contenedor',
  'track.bl': 'BL',
  'track.documents': 'Documentos',
  'track.documentsEmpty': 'Los documentos aparecen aquí a medida que se completa cada etapa.',
  'track.updated': 'Actualizado {when}',
  'track.save': 'Guardar',
  'track.saved': 'Guardado',
  'track.tasks': '{done} de {total} tareas',
  'track.parties': 'Exportador e importador',
  'track.route': 'Ruta',
  'track.code': 'Código',
  'status.IN_PROGRESS': 'En curso',
  'status.COMPLETED': 'Concluido',
  'status.DISPUTE': 'En análisis',
  'status.CANCELLED': 'Cerrado',
  'state.done': 'Completada',
  'state.current': 'En curso',
  'state.upcoming': 'Siguiente',
  'login.title': 'Iniciar sesión',
  'login.subtitle': 'Usa el mismo correo y contraseña de la plataforma Amazon Trade.',
  'login.email': 'Correo',
  'login.password': 'Contraseña',
  'login.submit': 'Iniciar sesión',
  'login.error': 'Correo o contraseña incorrectos.',
  'login.locked': 'Cuenta bloqueada temporalmente. Inténtalo más tarde.',
  'login.noCompany': 'La app es para cuentas de exportador o importador.',
  'mine.title': 'Mis embarques',
  'mine.empty': 'Aún no hay embarques. Aparecen cuando se confirma un pedido.',
  'mine.logout': 'Salir',
  'common.back': 'Volver',
  'common.retry': 'Reintentar',
  'common.open': 'Abrir',
  'common.remove': 'Quitar',
}

const DICTS: Record<Lang, Record<Key, string>> = { pt, en, es }
export const INTL: Record<Lang, string> = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' }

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
    const relative = (iso: string) => {
      const diff = (Date.now() - new Date(iso).getTime()) / 1000
      const rtf = new Intl.RelativeTimeFormat(INTL[lang], { numeric: 'auto' })
      if (diff < 60) return rtf.format(0, 'second')
      if (diff < 3600) return rtf.format(-Math.round(diff / 60), 'minute')
      if (diff < 86400) return rtf.format(-Math.round(diff / 3600), 'hour')
      return rtf.format(-Math.round(diff / 86400), 'day')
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
