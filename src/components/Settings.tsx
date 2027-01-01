import { useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { ShieldCheck, Plus, Trash2, LockKeyhole } from 'lucide-react'
import { getSettings, stages, template } from '../model'
import { useDesk, save, fail, set, notify, desktop } from '../store'
import { variables } from '../reports'
import { Heading } from './Ui'

export function Settings() {
  const { records, busy } = useDesk()
  const settings = getSettings(records)
  const [draft, update] = useState(settings.data)
  const [password, secret] = useState('')
  const cols = JSON.parse(draft.columns) as string[]
  const change = (list: string[]) => update({ ...draft, columns: JSON.stringify(list) })
  const commit = () => {
    const next = cols.map((x) => x.trim())
    if (
      next.some((x) => !x) ||
      new Set(next).size !== next.length ||
      next.slice(8).some((x) => stages.includes(x))
    )
      return notify('Column names must be distinct and nonempty.')
    if (!draft.template.trim()) return notify('Enter a report template.')
    save({ ...settings, data: { ...draft, columns: JSON.stringify(next) } })
  }
  const backup = async (restore: boolean) => {
    if (password.length < 12) return notify('Use at least 12 characters.')
    if (restore && !confirm('Replace all records, evidence and history with the selected backup?')) return
    set({ busy: true })
    try {
      const result = await invoke<import('../model').Snapshot | null>('encrypted_backup', {
        password,
        restore,
      })
      if (result) {
        set({ ...result, query: '', folder: '', filter: '', currency: '', page: 'Overview' })
        notify('Workspace restored')
      }
      secret('')
    } catch (e) {
      fail(e)
    } finally {
      set({ busy: false })
    }
  }
  return (
    <>
      <Heading title="Settings">
        <button className="primary" disabled={busy} onClick={commit}>
          Save settings
        </button>
      </Heading>
      <div className="grid-two settings">
        <section className="card">
          <h2>Board columns</h2>
          <p>
            Rename the eight standard stages or add custom stages. Standard stages retain their reporting
            meaning.
          </p>
          {cols.map((name, i) => (
            <div className="row" key={i}>
              <label>
                {stages[i] ?? 'Custom'}
                <input
                  value={name}
                  maxLength={70}
                  disabled={i >= 8 && records.some((r) => r.data.stage === name)}
                  onChange={(e) => change(cols.map((item, n) => (i === n ? e.target.value : item)))}
                />
              </label>
              {i >= 8 && (
                <button
                  title="Remove column"
                  disabled={records.some((r) => r.data.stage === name)}
                  onClick={() => change(cols.filter((_, n) => n !== i))}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          ))}
          <button
            className="btn"
            disabled={cols.length >= 32}
            onClick={() => change([...cols, 'New column ' + (cols.length + 1)])}
          >
            <Plus />
            Add column
          </button>
        </section>
        <div className="stack">
          <section className="card">
            <h2>Report template</h2>
            <p>Use these fields in your Markdown template.</p>
            <code>{variables.map((v) => '{{' + v + '}}').join(' ')}</code>
            <textarea
              aria-label="Report template"
              value={draft.template}
              onChange={(e) => update({ ...draft, template: e.target.value })}
            />
            <button className="btn" onClick={() => update({ ...draft, template })}>
              Restore default template
            </button>
            <label>
              Default redaction phrases
              <textarea value={draft.redact} onChange={(e) => update({ ...draft, redact: e.target.value })} />
            </label>
          </section>
          {desktop ? (
            <section className="card">
              <h2>
                <ShieldCheck />
                Encrypted backups
              </h2>
              <p>
                Backups include local records, note history and attachments. Use a unique passphrase. Keep it
                safe for recovery.
              </p>
              <label>
                Passphrase
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => secret(e.target.value)}
                />
              </label>
              <div className="actions">
                <button disabled={busy} className="btn" onClick={() => backup(false)}>
                  <LockKeyhole />
                  Create backup
                </button>
                <button disabled={busy} className="btn" onClick={() => backup(true)}>
                  Restore backup
                </button>
              </div>
            </section>
          ) : (
            <section className="card">
              <h2>Browser workspace</h2>
              <p>
                This browser stores its own records and attachments. Clearing this site’s data removes them.
                Open the Windows app for encrypted backups and the desktop workspace.
              </p>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
