import { type Page } from '@playwright/test'
import { create, months, severity, stages, type Snapshot } from '../../src/model'
export function fictional(): Snapshot {
  const date = new Date()
  const data = months(date)
  const programs = [
    'Northwind Labs',
    'Acorn Cloud',
    'Sundial Studio',
    'Lantern Systems',
    'Maple Works',
    'Orbit Notes',
  ].map((title, i) => ({
    ...create('program', {
      platform: ['HackerOne', 'Bugcrowd', 'Intigriti', 'Custom'][i % 4],
      scope: 'Only the staging workspace in the approved program scope.',
      tags: 'web, staging',
    }),
    title,
    updated: date.toISOString(),
  }))
  const projects = programs.slice(0, 4).map((p, i) => ({
    ...create('project', { program: p.id }),
    title: ['Workspace review', 'Team permissions', 'Release checks', 'Account settings'][i],
    updated: date.toISOString(),
  }))
  const titles = [
    'Workspace member visibility',
    'Notification preferences',
    'Shared report access',
    'Session expiry behavior',
    'Team invitation controls',
    'Workspace audit history',
    'Profile settings',
    'Guest view permissions',
    'Account recovery',
    'Export permissions',
    'Saved searches',
    'Profile privacy',
  ]
  const findings = Array.from({ length: 24 }, (_, i) => {
    const stage =
      i < 5 ? stages[i + 1] : i < 8 ? 'Duplicate' : i < 17 ? 'Accepted' : i < 20 ? 'Triaged' : 'Draft'
    const paid = i >= 8 && i < 17
    const r = create('finding', {
      program: programs[i % programs.length].id,
      stage,
      severity: severity[[1, 2, 0, 3, 2, 1, 3, 2, 1, 4, 0, 2][i % 12]],
      date: stage === 'Draft' ? '' : data[i % 6].key + '-01',
      payment: paid ? 'Confirmed' : i === 2 ? 'Pending' : 'None',
      amount: String([120000, 240000, 160000, 380000, 280000, 490000, 70000, 90000, 180000][i % 9]),
      paid: paid ? data[(i - 8) % 6].key + '-01' : '',
      description: 'Fictional report for the demo workspace.',
      impact: 'Unintended visibility in the sample workspace.',
      remediation: 'Review permission checks.',
    })
    return { ...r, title: titles[i % 12] + (i >= 12 ? ' · follow-up' : ''), updated: date.toISOString() }
  })
  const notes = [
    {
      ...create('note', {
        body: '# Weekly review\n\n- [ ] Verify approved scope\n- [x] Record program changes',
        folder: 'Planning',
      }),
      title: 'Weekly review',
      updated: date.toISOString(),
    },
  ]
  const events = [findings[0], notes[0], programs[1], findings[1], projects[0]].map((r, i) => ({
    kind: r.kind,
    title: r.title,
    action: i % 2 ? 'Created' : 'Updated',
    stamp: new Date(date.getTime() - i * 86400000).toISOString(),
  }))
  return { records: [...findings, ...projects, ...programs, ...notes], events, evidence: [] }
}
export async function openDesk(page: Page, data = fictional()) {
  await page.addInitScript((snapshot) => {
    const w = window as unknown as { __TAURI_INTERNALS__: unknown; isTauri: boolean }
    w.isTauri = true
    w.__TAURI_INTERNALS__ = {
      invoke: async (cmd: string, args: { record: Snapshot['records'][number]; text: string }) => {
        if (cmd === 'load') return snapshot
        if (cmd === 'save_record') {
          const record = { ...args.record, updated: new Date().toISOString() }
          snapshot.records = [record, ...snapshot.records.filter((r) => r.id !== record.id)]
          return snapshot
        }
        if (cmd === 'search')
          return snapshot.records
            .filter((r) => JSON.stringify(r).toLowerCase().includes(args.text.toLowerCase()))
            .map((r) => r.id)
        if (cmd === 'history') return []
        throw Error('Unsupported test command: ' + cmd)
      },
    }
  }, data)
  await page.goto('/')
  await page.waitForSelector('.content')
}
