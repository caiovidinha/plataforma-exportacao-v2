import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

/**
 * Armazenamento local. No aparelho: SecureStore (Keychain / Keystore), que também guarda o refresh token.
 * Na versão web (só para desenvolvimento) cai no localStorage.
 */
const web = Platform.OS === 'web'

export const storage = {
  async get(key: string): Promise<string | null> {
    if (web) return globalThis.localStorage?.getItem(key) ?? null
    return SecureStore.getItemAsync(key)
  },
  async set(key: string, value: string) {
    if (web) return globalThis.localStorage?.setItem(key, value)
    return SecureStore.setItemAsync(key, value)
  },
  async remove(key: string) {
    if (web) return globalThis.localStorage?.removeItem(key)
    return SecureStore.deleteItemAsync(key)
  },
}

export interface SavedShipment {
  code: string
  number: string
  product: string
  stageTitle: string
  status: string
}

const SAVED = 'saved_shipments'

export async function listSaved(): Promise<SavedShipment[]> {
  try {
    return JSON.parse((await storage.get(SAVED)) ?? '[]') as SavedShipment[]
  } catch {
    return []
  }
}

export async function saveShipment(s: SavedShipment) {
  const list = (await listSaved()).filter((x) => x.code !== s.code)
  await storage.set(SAVED, JSON.stringify([s, ...list].slice(0, 12)))
}

export async function removeSaved(code: string) {
  await storage.set(SAVED, JSON.stringify((await listSaved()).filter((x) => x.code !== code)))
}
