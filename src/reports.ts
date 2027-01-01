import { type Entry, type Snapshot, nameOf, money, value, minor } from './model'
export const variables = [
  'title',
  'program',
  'project',
  'severity',
  'vector',
  'score',
  'cwe',
  'component',
  'description',
  'steps',
  'impact',
  'remediation',
  'date',
  'stage',
  'reward',
  'evidence',
]
export function redactor(terms: string, automatic: boolean) {
  const list = terms
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
  return (input: string) => {
    let text = input
    if (automatic)
      text = text
        .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted]')
        .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[redacted]')
        .replace(/\b(?:bearer\s+|(?:token|password|api[_-]?key|secret)\s*[:=]\s*)[^\s,;]+/gi, '[redacted]')
    for (const term of list) text = text.split(term).join('[redacted]')
    return text
  }
}
export function report(entry: Entry, state: Snapshot, template: string, terms: string, automatic: boolean) {
  const d = entry.data
  const redact = redactor(terms, automatic)
  const fields: Record<string, string> = {
    ...d,
    title: entry.title,
    program: nameOf(state.records, d.program),
    project: nameOf(state.records, d.project),
    reward: d.payment === 'None' ? '' : money(value(entry), d.currency),
    evidence: state.evidence
      .filter((e) => e.owner === entry.id)
      .map((e) => '- ' + e.name)
      .join('\n'),
  }
  const safe = Object.fromEntries(variables.map((k) => [k, redact(fields[k] || '')]))
  const markdown = redact(
    template.replace(/\{\{(\w+)\}\}/g, (token, key) => (Object.hasOwn(safe, key) ? safe[key] : token)),
  )
  return { markdown, json: JSON.stringify({ fields: safe, report: markdown }, null, 2) }
}
const csvCell = (text: string) =>
  '"' + (/^[\s]*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
export function csv(rows: Entry[], records: Entry[]) {
  const header = [
    'Finding',
    'Program',
    'Platform',
    'Status',
    'Amount',
    'Currency',
    'Submission',
    'Confirmation',
  ]
  const data = rows.map((r) => [
    r.title,
    nameOf(records, r.data.program),
    records.find((p) => p.id === r.data.program)?.data.platform ?? '',
    r.data.payment,
    (value(r) / 10 ** minor(r.data.currency)).toFixed(minor(r.data.currency)),
    r.data.currency,
    r.data.date,
    r.data.paid,
  ])
  return '\ufeff' + [header, ...data].map((line) => line.map(csvCell).join(',')).join('\r\n')
}
export async function pdf(markdown: string) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const canvas = document.createElement('canvas')
  canvas.width = 1190
  canvas.height = 1684
  const context = canvas.getContext('2d')!
  await document.fonts.ready
  let y = 90
  const blank = () => {
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#17171b'
    y = 90
  }
  const page = () => {
    doc.addImage(canvas, 'PNG', 0, 0, 595, 842, undefined, 'FAST')
  }
  blank()
  let code = false
  for (const raw of markdown.split('\n')) {
    if (raw.startsWith('```')) {
      code = !code
      continue
    }
    const heading = raw.startsWith('#')
    const size = heading ? (raw.startsWith('##') ? 32 : 44) : 23
    const font =
      (heading ? 'bold ' : '') +
      size +
      'px ' +
      (code ? 'monospace' : '"Geist Variable", Segoe UI, sans-serif')
    context.font = font
    const text = raw.replace(/^#+\s/, '').replaceAll('**', '')
    let line = ''
    const print = () => {
      if (y + size > canvas.height - 80) {
        page()
        doc.addPage()
        blank()
        context.font = font
      }
      context.fillText(line, 84, y)
      y += size * 1.5
      line = ''
    }
    for (const part of text.split(/(\s+)/)) {
      if (context.measureText(line + part).width > 1010 && line) print()
      for (const c of part) {
        if (context.measureText(line + c).width > 1010) print()
        line += c
      }
    }
    print()
  }
  page()
  return new Uint8Array(doc.output('arraybuffer'))
}
