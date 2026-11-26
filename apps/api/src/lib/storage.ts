import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { eq } from 'drizzle-orm'
import type { Config } from '../config'
import type { Db, DbOrTx } from '../db/client'
import { fileBlobs } from '../db/schema'

/** Contrato de armazenamento. Trocar por S3/GCS = nova implementação desta interface. */
export interface StorageAdapter {
  /** `tx`: transação em andamento (usada pelo driver de banco; os demais ignoram). */
  put(key: string, data: Buffer, tx?: DbOrTx): Promise<void>
  get(key: string): Promise<Buffer>
  delete(key: string): Promise<void>
}

class LocalStorage implements StorageAdapter {
  constructor(private root: string) {}
  private resolve(key: string) {
    const full = path.resolve(this.root, key)
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error('invalid_storage_key')
    return full
  }
  async put(key: string, data: Buffer) {
    const full = this.resolve(key)
    await mkdir(path.dirname(full), { recursive: true })
    await writeFile(full, data)
  }
  get(key: string) {
    return readFile(this.resolve(key))
  }
  async delete(key: string) {
    await rm(this.resolve(key), { force: true })
  }
}

/** Arquivos dentro do Postgres: simples e persistente onde o disco é apagado a cada reinício. */
export class DbStorage implements StorageAdapter {
  constructor(private db: Db) {}
  async put(key: string, data: Buffer, tx: DbOrTx = this.db) {
    await tx.insert(fileBlobs).values({ key, data }).onConflictDoUpdate({ target: fileBlobs.key, set: { data } })
  }
  async get(key: string) {
    const [row] = await this.db.select({ data: fileBlobs.data }).from(fileBlobs).where(eq(fileBlobs.key, key)).limit(1)
    if (!row) throw new Error('not_found')
    return row.data
  }
  async delete(key: string) {
    await this.db.delete(fileBlobs).where(eq(fileBlobs.key, key))
  }
}

export class MemoryStorage implements StorageAdapter {
  private files = new Map<string, Buffer>()
  async put(key: string, data: Buffer) {
    this.files.set(key, data)
  }
  async get(key: string) {
    const f = this.files.get(key)
    if (!f) throw new Error('not_found')
    return f
  }
  async delete(key: string) {
    this.files.delete(key)
  }
}

export function createStorage(cfg: Pick<Config, 'STORAGE_DRIVER' | 'STORAGE_LOCAL_DIR'>, db: Db): StorageAdapter {
  if (cfg.STORAGE_DRIVER === 'db') return new DbStorage(db)
  return new LocalStorage(path.resolve(cfg.STORAGE_LOCAL_DIR))
}
