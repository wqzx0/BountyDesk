import { matches, type Snapshot, type Entry, type Version, type Evidence, type Activity } from './model'

const empty = (): Snapshot => ({ records: [], evidence: [], events: [] })
let connection: Promise<IDBDatabase> | undefined

function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('bountydesk-browser', 1)
      request.onupgradeneeded = () => {
        for (const name of ['workspace', 'files', 'versions']) request.result.createObjectStore(name)
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          connection = undefined
        }
        resolve(db)
      }
    }).catch((error) => {
      connection = undefined
      throw new Error('Browser storage is unavailable. Allow site data and retry. ' + String(error))
    })
  }
  return connection
}

async function read<T>(store: string, key: string): Promise<T | undefined> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export const loadBrowser = async () => (await read<Snapshot>('workspace', 'current')) ?? empty()
export const browserHistory = async (id: string) => (await read<Version[]>('versions', id)) ?? []
export async function browserBytes(id: string) {
  const data = await read<ArrayBuffer>('files', id)
  if (!data) throw Error('Attachment not found.')
  return data
}

export async function browserSearch(text: string) {
  const words = text.trim().split(/\s+/)
  return (await loadBrowser()).records.filter((r) => words.every((word) => matches(r, word))).map((r) => r.id)
}

// Read and write the snapshot in the same transaction so concurrent tabs cannot lose changes.
async function update(change: (snapshot: Snapshot, tx: IDBTransaction) => Activity): Promise<Snapshot> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['workspace', 'versions', 'files'], 'readwrite')
    const store = tx.objectStore('workspace')
    const request = store.get('current')
    let state: Snapshot
    let failure: unknown
    request.onsuccess = () => {
      try {
        state = request.result ?? empty()
        const event = change(state, tx)
        state.events = [event, ...state.events].slice(0, 200)
        store.put(state, 'current')
      } catch (error) {
        failure = error
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(state)
    tx.onabort = () => reject(failure ?? tx.error ?? Error('Could not save this workspace.'))
  })
}

export function browserSave(record: Entry) {
  return update((state, tx) => {
    const previous = state.records.find((r) => r.id === record.id)
    if ((previous?.updated ?? '') !== record.updated)
      throw Error('This record changed. Reopen it before saving.')
    if (record.kind === 'finding') {
      const d = record.data
      if (!state.records.some((r) => r.kind === 'program' && r.id === d.program))
        throw Error('Select a program.')
      if (
        d.project &&
        !state.records.some((r) => r.kind === 'project' && r.id === d.project && r.data.program === d.program)
      )
        throw Error('Select a project from this program.')
      if (d.score && !(Number(d.score) >= 0 && Number(d.score) <= 10))
        throw Error('Enter a CVSS score from 0 to 10.')
      if (d.payment === 'Confirmed' && !d.paid) throw Error('Enter the confirmation date.')
    }
    if (
      record.kind === 'project' &&
      state.records.some((r) => r.data.project === record.id && r.data.program !== record.data.program)
    )
      throw Error('Unlink findings before changing this project’s program.')
    if (previous?.kind === 'note') {
      const versions = tx.objectStore('versions')
      const request = versions.get(record.id)
      request.onsuccess = () =>
        versions.put(
          [
            { owner: record.id, title: previous.title, data: previous.data, saved: previous.updated },
            ...(request.result ?? []),
          ],
          record.id,
        )
    }
    const stamp = new Date().toISOString()
    state.records = [{ ...record, updated: stamp }, ...state.records.filter((r) => r.id !== record.id)]
    return { kind: record.kind, title: record.title, action: previous ? 'Updated' : 'Created', stamp }
  })
}

export function browserDelete(id: string) {
  return update((state, tx) => {
    const entry = state.records.find((r) => r.id === id)
    if (!entry || entry.kind === 'program' || entry.kind === 'settings')
      throw Error('This record cannot be deleted.')
    if (state.records.some((r) => r.data.project === id))
      throw Error('Unlink findings before removing this project.')
    tx.objectStore('versions').delete(id)
    for (const file of state.evidence) if (file.owner === id) tx.objectStore('files').delete(file.id)
    state.evidence = state.evidence.filter((file) => file.owner !== id)
    state.records = state.records.filter((r) => r.id !== id)
    return { kind: entry.kind, title: entry.title, action: 'Deleted', stamp: new Date().toISOString() }
  })
}

export function browserAttach(owner: string, name: string, data: ArrayBuffer) {
  return update((state, tx) => {
    if (!state.records.some((r) => r.id === owner && ['note', 'finding'].includes(r.kind)))
      throw Error('Save the record before attaching files.')
    if (!data.byteLength || data.byteLength > 25 * 1024 * 1024)
      throw Error('Choose a nonempty file up to 25 MB.')
    const item: Evidence = {
      id: crypto.randomUUID(),
      owner,
      name,
      size: data.byteLength,
      created: new Date().toISOString(),
    }
    tx.objectStore('files').put(data, item.id)
    state.evidence.unshift(item)
    return { kind: 'evidence', title: name, action: 'Attached', stamp: item.created }
  })
}

export function browserDetach(id: string) {
  return update((state, tx) => {
    const item = state.evidence.find((e) => e.id === id)
    if (!item) throw Error('Attachment not found.')
    state.evidence = state.evidence.filter((e) => e.id !== id)
    tx.objectStore('files').delete(id)
    return { kind: 'evidence', title: item.name, action: 'Removed', stamp: new Date().toISOString() }
  })
}
