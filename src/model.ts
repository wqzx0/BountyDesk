export const pages = [
  'Overview',
  'Programs',
  'Findings',
  'Board',
  'Notes',
  'Evidence',
  'Earnings',
  'Settings',
] as const
export type Page = (typeof pages)[number]
export const stages = [
  'Draft',
  'Pending Review',
  'Submitted',
  'Triaged',
  'Accepted',
  'Duplicate',
  'Resolved',
  'Closed',
]
export const severity = ['Critical', 'High', 'Medium', 'Low', 'Informational']
export const platforms = ['HackerOne', 'Bugcrowd', 'Intigriti', 'Custom']
export const currencies = [
  'USD',
  'EUR',
  'GBP',
  'CZK',
  'CAD',
  'AUD',
  'JPY',
  'CHF',
  'INR',
  'BRL',
  'PLN',
  'SEK',
  'NOK',
  'DKK',
  'SGD',
  'NZD',
  'ZAR',
  'MXN',
  'AED',
  'KWD',
  'CNY',
  'HKD',
  'KRW',
]
export type Kind = 'program' | 'project' | 'finding' | 'note' | 'settings'
export type Entry = { id: string; kind: Kind; title: string; data: Record<string, string>; updated: string }
export type Evidence = { id: string; owner: string; name: string; size: number; created: string }
export type Activity = { kind: Kind | 'evidence'; title: string; action: string; stamp: string }
export type Snapshot = { records: Entry[]; evidence: Evidence[]; events: Activity[] }
export type Version = { owner: string; title: string; data: Entry['data']; saved: string }
export const template = `# {{title}}

**Program:** {{program}}  
**Severity:** {{severity}} · **CVSS:** {{score}} {{vector}} · **CWE:** {{cwe}}

## Summary
{{description}}

## Affected component
{{component}}

## Reproduction notes
{{steps}}

## Impact
{{impact}}

## Remediation
{{remediation}}

## Evidence
{{evidence}}`
export const defaults = {
  program: {
    platform: 'HackerOne',
    url: '',
    scope: '',
    excluded: '',
    restrictions: '',
    disclosure: '',
    range: '',
    notes: '',
    tags: '',
    state: 'Active',
  },
  project: { program: '', state: 'Active', notes: '' },
  finding: {
    program: '',
    project: '',
    description: '',
    severity: 'Medium',
    vector: '',
    score: '',
    cwe: '',
    component: '',
    steps: '',
    impact: '',
    remediation: '',
    date: '',
    amount: '0',
    currency: 'USD',
    payment: 'None',
    paid: '',
    stage: 'Draft',
  },
  note: { folder: 'General', body: '' },
  settings: { columns: JSON.stringify(stages), template, redact: '' },
}
export const settingsId = '00000000-0000-4000-8000-000000000001'
export function create(kind: Kind, fields: Record<string, string> = {}): Entry {
  return {
    kind,
    id: kind === 'settings' ? settingsId : crypto.randomUUID(),
    title: kind === 'settings' ? 'Workspace preferences' : '',
    data: { ...defaults[kind], ...fields },
    updated: '',
  }
}
export const getSettings = (records: Entry[]) =>
  records.find((e) => e.kind === 'settings') ?? create('settings')
export const byKind = (rows: Entry[], kind: Kind) => rows.filter((r) => r.kind === kind)
export const nameOf = (rows: Entry[], id: string) => rows.find((r) => r.id === id)?.title ?? 'Unassigned'
export const columns = (records: Entry[]) => JSON.parse(getSettings(records).data.columns) as string[]
export const stageName = (r: Entry, cols: string[]) => cols[stages.indexOf(r.data.stage)] ?? r.data.stage
export const day = (date: string) =>
  date ? new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
export const today = () => new Date().toLocaleDateString('sv-SE')
export const minor = (currency: string) =>
  new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
export const money = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(
    amount / 10 ** minor(currency),
  )
export const value = (r: Entry) => Number(r.data.amount)
export const amount = (text: string, currency: string) => {
  const digits = minor(currency)
  if (!/^\d+(\.\d+)?$/.test(text) || text.split('.')[1]?.length > digits)
    throw Error('Use a valid amount for ' + currency + '.')
  const [whole, fraction = ''] = text.split('.')
  const n = Number(whole + fraction.padEnd(digits, '0'))
  if (!Number.isSafeInteger(n) || n > 999999999999) throw Error('Amount exceeds the supported range.')
  return String(n)
}
export const totals = (rows: Entry[], status: string) =>
  rows
    .filter((r) => r.data.payment === status)
    .reduce(
      (result, r) => {
        const key = r.data.currency
        result[key] = (result[key] ?? 0) + value(r)
        return result
      },
      {} as Record<string, number>,
    )
export const submitted = (r: Entry) =>
  !!r.data.date || ['Submitted', 'Triaged', 'Accepted', 'Duplicate', 'Resolved'].includes(r.data.stage)
export const accepted = (r: Entry) => ['Accepted', 'Resolved'].includes(r.data.stage)
export const matches = (e: Entry, q: string) =>
  [e.title, ...Object.values(e.data)].join(' ').toLowerCase().includes(q.toLowerCase())
export function months(end: Date, count = 6) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(end.getFullYear(), end.getMonth() - count + i + 1, 1)
    return {
      key: d.toLocaleDateString('sv-SE').slice(0, 7),
      month: d.toLocaleDateString('en', { month: 'short' }),
    }
  })
}
