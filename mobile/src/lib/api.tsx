import Constants from 'expo-constants'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { demoRequest, demoUser } from './demo'
import { storage } from './storage'

/** Mesmo formato de `TrackingDto` da API (packages/shared). */
export interface Tracking {
  code: string
  number: string
  status: 'IN_PROGRESS' | 'COMPLETED' | 'DISPUTE' | 'CANCELLED'
  stage: string
  stageTitle: string
  product: string
  quantityKg: number
  incoterm: string
  origin: { code: string; name: string; country: string }
  destination: { code: string; name: string; country: string }
  exporter?: string
  importer?: string
  shipmentId?: string
  progress: number
  stages: {
    stage: string
    title: string
    description: string
    state: 'done' | 'current' | 'upcoming'
    enteredAt: string | null
    completedAt: string | null
    tasks: { key: string; title: string; done: boolean; completedAt: string | null }[]
  }[]
  vessel: { name?: string; voyage?: string; containers?: string[]; bl?: string; etd?: string; eta?: string; status?: string; statusLabel?: string }
  events: { id: string; at: string; title: string; kind: 'stage' | 'task' | 'tracking' | 'document' | 'shipment' }[]
  createdAt: string
  updatedAt: string
  completedAt: string | null
  documents?: { id: string; type: string; label: string; fileName: string; createdAt: string }[]
}

export const API_URL = String(Constants.expoConfig?.extra?.apiUrl ?? 'https://api.amazontrade.com.br').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

const REFRESH_KEY = 'refresh_token'

async function raw<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (init.body) headers['content-type'] = 'application/json'
  if (init.token) headers.authorization = `Bearer ${init.token}`
  const res = await fetch(`${API_URL}${path}`, { ...init, headers })
  if (!res.ok) {
    let code = `http_${res.status}`
    try {
      code = ((await res.json()) as { error?: { code?: string } }).error?.code ?? code
    } catch {
      /* corpo vazio */
    }
    throw new ApiError(res.status, code)
  }
  return (await res.json()) as T
}

// ------------------------------------------------------------------ sessão (conta de exportador/importador)
interface TokenPair {
  accessToken: string
  refreshToken: string
}
interface Session {
  ready: boolean
  signedIn: boolean
  user: { fullName: string; email: string; company: { legalName: string; type: string } | null } | null
  /** Demonstração: exportadora de exemplo, sem servidor (veja lib/demo.ts). */
  demo: boolean
  login: (email: string, password: string) => Promise<void>
  enterDemo: () => void
  logout: () => Promise<void>
  /** Chamada autenticada; renova o access token uma vez se expirou. */
  authed: <T>(path: string, init?: RequestInit) => Promise<T>
}
const SessionCtx = createContext<Session | null>(null)

let access: string | null = null
let refreshing: Promise<boolean> | null = null

async function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const token = await storage.get(REFRESH_KEY)
    if (!token) return false
    try {
      const pair = await raw<TokenPair>('/auth/token/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: token }) })
      access = pair.accessToken
      await storage.set(REFRESH_KEY, pair.refreshToken)
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await storage.remove(REFRESH_KEY)
      return false
    }
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<Session['user']>(null)
  const [demo, setDemo] = useState(false)
  // lido por `authed` sem recriá-la (senão a carga inicial de /auth/me rodaria de novo e tiraria da demonstração)
  const demoRef = useRef(false)

  /** Sessão perdida (refresh expirado/revogado): volta para o login. */
  const signedOut = useCallback(() => {
    access = null
    setUser(null)
    return new ApiError(401, 'signed_out')
  }, [])

  const authed = useCallback(
    async <T,>(path: string, init: RequestInit = {}) => {
      if (demoRef.current) return demoRequest<T>(path)
      if (!access && !(await refresh())) throw signedOut()
      try {
        return await raw<T>(path, { ...init, token: access })
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          if (await refresh()) return raw<T>(path, { ...init, token: access })
          throw signedOut()
        }
        throw e
      }
    },
    [signedOut],
  )

  const loadMe = useCallback(
    () =>
      authed<Session['user']>('/auth/me').then(
        (u) => setUser(u),
        () => setUser(null),
      ),
    [authed],
  )

  useEffect(() => {
    // sessão salva no aparelho? (refresh token no Keychain/Keystore)
    void Promise.resolve()
      .then(loadMe)
      .finally(() => setReady(true))
  }, [loadMe])

  const login = useCallback(
    async (email: string, password: string) => {
      const pair = await raw<TokenPair>('/auth/token', { method: 'POST', body: JSON.stringify({ email: email.trim().toLowerCase(), password }) })
      access = pair.accessToken
      const me = await raw<Session['user']>('/auth/me', { token: access })
      // o app é só para exportadores e importadores (a equipe interna usa o site)
      if (!me?.company) {
        await raw('/auth/token/revoke', { method: 'POST', body: JSON.stringify({ refreshToken: pair.refreshToken }) }).catch(() => undefined)
        access = null
        throw new ApiError(403, 'company_required')
      }
      await storage.set(REFRESH_KEY, pair.refreshToken)
      setUser(me)
    },
    [],
  )

  const enterDemo = useCallback(() => {
    demoRef.current = true
    setDemo(true)
    setUser(demoUser)
  }, [])

  const logout = useCallback(async () => {
    if (demoRef.current) {
      demoRef.current = false
      setDemo(false)
      setUser(null)
      return
    }
    const token = await storage.get(REFRESH_KEY)
    if (token) await raw('/auth/token/revoke', { method: 'POST', body: JSON.stringify({ refreshToken: token }) }).catch(() => undefined)
    await storage.remove(REFRESH_KEY)
    access = null
    setUser(null)
  }, [])

  const value = useMemo<Session>(() => ({ ready, signedIn: !!user, user, demo, login, enterDemo, logout, authed }), [ready, user, demo, login, enterDemo, logout, authed])
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>
}

export function useSession() {
  const v = useContext(SessionCtx)
  if (!v) throw new Error('SessionProvider ausente')
  return v
}
