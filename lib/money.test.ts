import { describe, expect, it } from 'vitest'
import { formatPence, parsePoundsToPence } from './money'

describe('parsePoundsToPence', () => {
  it('parses whole and decimal amounts exactly', () => {
    expect(parsePoundsToPence('249.99')).toBe(24999)
    expect(parsePoundsToPence('12')).toBe(1200)
    expect(parsePoundsToPence('12.5')).toBe(1250)
    expect(parsePoundsToPence('0.07')).toBe(7)
    expect(parsePoundsToPence('£19.10')).toBe(1910)
  })
  it('handles refunds as negatives', () => {
    expect(parsePoundsToPence('-5.5')).toBe(-550)
  })
  it('rejects junk', () => {
    expect(parsePoundsToPence('abc')).toBeNull()
    expect(parsePoundsToPence('')).toBeNull()
    expect(parsePoundsToPence('1.234')).toBeNull()
    expect(parsePoundsToPence('1e3')).toBeNull()
  })
})

describe('formatPence', () => {
  it('formats pounds and pence', () => {
    expect(formatPence(24999)).toBe('£249.99')
    expect(formatPence(5)).toBe('£0.05')
    expect(formatPence(123456)).toBe('£1,234.56')
    expect(formatPence(-550)).toBe('-£5.50')
  })
})
