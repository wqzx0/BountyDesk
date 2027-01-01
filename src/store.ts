import { create as zustand } from 'zustand'
import { invoke, isTauri } from '@tauri-apps/api/core'
import * as browser from './browser'
import type { Version } from './model'
import { save as chooseFile } from '@tauri-apps/plugin-dialog'
import { writeFile } from '@tauri-apps/plugin-fs'
import { type Entry, type Snapshot, type Page, type Evidence, create } from './model'
type State = Snapshot & {
  page: Page
  editor: Entry | null
  report: Entry | null
  message: string
  busy: boolean
  ready: boolean
  query: string
  filter: string
  folder: string
  currency: string
}
export const useDesk = zustand<State>(() => ({
  records: [],
  evidence: [],
  events: [],
  page: 'Overview',
  editor: null,
  report: null,
  message: '',
  busy: false,
  ready: false,
  query: '',
  filter: '',
  folder: '',
  currency: '',
}))
export const set = useDesk.setState,
  read = useDesk.getState
export const notify = (message: string) => set({ message })
export const fail = (e: unknown) => notify(e instanceof Error ? e.message : String(e))
export const desktop = isTauri()
export const search = (text: string) =>
  desktop ? invoke<string[]>('search', { text }) : browser.browserSearch(text)
export const history = (id: string) =>
  desktop ? invoke<Version[]>('history', { id }) : browser.browserHistory(id)
export function go(page: Page, filter = '') {
  set({ page, query: '', filter, folder: '', editor: null, report: null })
}
export function edit(entry: Entry) {
  set({ editor: entry })
}
export async function run(task: () => Promise<Snapshot | void>, message = '') {
  if (read().busy) return
  set({ busy: true })
  try {
    const data = await task()
    if (data) set(data)
    if (message) notify(message)
  } catch (error) {
    fail(error)
  } finally {
    set({ busy: false })
  }
}
export async function load() {
  await run(async () => {
    const data = desktop ? await invoke<Snapshot>('load') : await browser.loadBrowser()
    set({ ready: true, message: '' })
    return data
  })
}
export async function save(record: Entry, close = true) {
  await run(async () => {
    const data = desktop
      ? await invoke<Snapshot>('save_record', { record })
      : await browser.browserSave(record)
    if (close) set({ editor: null })
    return data
  }, 'Saved locally')
}
export async function remove(record: Entry) {
  if (confirm('Permanently delete this ' + record.kind + ' and its evidence and history?'))
    await run(
      () =>
        desktop ? invoke<Snapshot>('delete_record', { id: record.id }) : browser.browserDelete(record.id),
      'Deleted',
    )
}
export function add(kind: Entry['kind'], data: Record<string, string> = {}) {
  const first = read().records.find((r) => r.kind === 'program' && r.data.state === 'Active')
  if (kind === 'finding' && !first && !data.program) {
    notify('Create an active program before adding a finding.')
    go('Programs')
    edit(create('program'))
    return
  }
  edit(
    create(kind, {
      ...((kind === 'finding' || kind === 'project') && first ? { program: first.id } : {}),
      ...data,
    }),
  )
}
export function files(owner: string, files: FileList) {
  const items = Array.from(files)
  return run(async () => {
    for (const file of items) {
      if (file.size > 25 * 1024 * 1024) throw Error('Each attachment must be 25 MB or smaller.')
      if (!desktop) {
        set(await browser.browserAttach(owner, file.name, await file.arrayBuffer()))
        continue
      }
      const name = btoa(
        Array.from(new TextEncoder().encode(file.name), (x) => String.fromCharCode(x)).join(''),
      )
      const data = await invoke<Snapshot>('attach', await file.arrayBuffer(), {
        headers: { 'x-owner': owner, 'x-name': name },
      })
      set(data)
    }
  }, 'Evidence attached')
}
export const bytes = (e: Evidence) =>
  desktop ? invoke<ArrayBuffer>('evidence_bytes', { id: e.id }) : browser.browserBytes(e.id)
export async function output(name: string, content: string | Uint8Array) {
  try {
    if (!desktop) {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(
        new Blob([typeof content === 'string' ? content : new Uint8Array(content)]),
      )
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 5000)
      return
    }
    const path = await chooseFile({
      defaultPath: name,
      filters: [{ name: 'File', extensions: [name.split('.').at(-1)!] }],
    })
    if (!path) return
    await writeFile(path, typeof content === 'string' ? new TextEncoder().encode(content) : content)
    notify('File exported')
  } catch (e) {
    fail(e)
  }
}
export function detach(id: string) {
  if (confirm('Remove this attachment from the workspace?'))
    run(
      () => (desktop ? invoke<Snapshot>('detach', { id }) : browser.browserDetach(id)),
      'Attachment removed',
    )
}
