// Money is integer pence everywhere. Convert only at the edges (forms and display).

export function formatPence(pence: number): string {
  const sign = pence < 0 ? '-' : ''
  const abs = Math.abs(pence)
  const pounds = Math.floor(abs / 100).toLocaleString('en-GB')
  return `${sign}£${pounds}.${String(abs % 100).padStart(2, '0')}`
}

/** "249.99" -> 24999, "12" -> 1200, "-5.5" -> -550. Returns null if invalid. No floats involved. */
export function parsePoundsToPence(input: string): number | null {
  const m = /^\s*(-)?£?\s*(\d{1,7})(?:\.(\d{1,2}))?\s*$/.exec(input)
  if (!m) return null
  const pence = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'))
  return m[1] ? -pence : pence
}
