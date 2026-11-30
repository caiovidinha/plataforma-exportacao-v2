/** Aceita "at7k2m9qx4", "AT 7K2M 9QX4"... e devolve AT-XXXX-XXXX (ou null). */
export function formatCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^AT/, '')
  return raw.length === 8 ? `AT-${raw.slice(0, 4)}-${raw.slice(4)}` : null
}
