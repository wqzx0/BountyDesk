import { describe, expect, it } from 'vitest'
import { amount, create, totals, template, minor, accepted, submitted, months } from '../../src/model'
import { csv, report, redactor } from '../../src/reports'

describe('financial records', () => {
  it('groups minor units separately and never combines currencies', () => {
    const rows = ['USD', 'EUR', 'JPY', 'USD'].map((currency, i) =>
      create('finding', {
        currency,
        amount: amount('50', currency),
        payment: i === 3 ? 'Pending' : 'Confirmed',
      }),
    )
    expect(totals(rows, 'Confirmed')).toEqual({ USD: 5000, EUR: 5000, JPY: 50 })
    expect(totals(rows, 'Pending')).toEqual({ USD: 5000 })
    expect(minor('KWD')).toBe(3)
    expect(amount('19.99', 'USD')).toEqual('1999')
    expect(() => amount('0.009', 'USD')).toThrow()
    expect(() => amount('3.2', 'JPY')).toThrow()
    expect(() => amount('-2', 'USD')).toThrow()
  })
  it('escapes spreadsheet expressions and quotation marks in CSV', () => {
    const r = { ...create('finding', { payment: 'Confirmed', amount: '4599' }), title: '=Example "trial"' }
    const out = csv([r], [])
    expect(out).toContain('"\'=Example ""trial"""')
    expect(out).toContain('"45.99","USD"')
  })
  it('includes the preceding year when crossing January', () => {
    expect(months(new Date(2026, 0, 1), 2).map((d) => d.key)).toEqual(['2025-12', '2026-01'])
  })
  it('uses the original board stage for report metrics', () => {
    const acceptedRow = create('finding', { stage: 'Accepted' })
    expect(accepted(acceptedRow)).toBe(true)
    expect(submitted(acceptedRow)).toBe(true)
    expect(submitted(create('finding'))).toBe(false)
  })
})
describe('export redaction', () => {
  it('removes exact phrases, email addresses and IP addresses from every format', () => {
    const entry = {
      ...create('finding', {
        description: 'alice@example.invalid 192.0.2.42',
        steps: 'Do not publish this phrase.',
      }),
      title: 'Secret title',
    }
    const view = report(
      entry,
      { records: [], events: [], evidence: [] },
      template,
      'Secret title\nthis phrase',
      true,
    )
    for (const content of [view.markdown, view.json]) {
      expect(content).not.toContain('Secret title')
      expect(content).not.toContain('this phrase')
      expect(content).not.toContain('alice@example.invalid')
      expect(content).not.toContain('192.0.2.42')
    }
  })
  it('uses literal matches, not patterns, and supports custom templates', () => {
    expect(redactor('a.b', false)('a.b and axb')).toBe('[redacted] and axb')
    const entry = { ...create('finding'), title: 'Test' }
    expect(
      report(entry, { records: [], events: [], evidence: [] }, '{{title}} • {{severity}}', '', false)
        .markdown,
    ).toBe('Test • Medium')
  })
})
