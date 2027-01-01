import { useEffect, useRef, useState } from 'react'
import { history } from '../store'
import { X, Paperclip, Trash2, History, Eye, FileDown, CheckSquare, Code, Heading2, Save } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  type Entry,
  type Version,
  byKind,
  columns,
  stages,
  platforms,
  severity,
  currencies,
  minor,
  amount,
  today,
} from '../model'
import { set, useDesk, save, remove, fail, files, notify } from '../store'
import { Attachment } from './Records'
import { Select } from './Ui'

export function Render({ text }: { text: string }) {
  return (
    <article className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{ img: ({ alt }) => <span>{alt}</span>, a: ({ children }) => <span>{children}</span> }}
      >
        {text}
      </Markdown>
    </article>
  )
}
export function Editor({ entry }: { entry: Entry }) {
  const { records, evidence, busy, message } = useDesk()
  const [draft, update] = useState(entry)
  const [versions, list] = useState<Version[]>([])
  const [preview, show] = useState(false)
  const [amountText, price] = useState(
    String(Number(entry.data.amount || 0) / 10 ** minor(entry.data.currency || 'USD')),
  )
  const ref = useRef<HTMLDialogElement>(null)
  const text = useRef<HTMLTextAreaElement>(null)
  const { kind, data: d } = draft
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(entry) ||
    (kind === 'finding' &&
      Number(amountText) !== Number(entry.data.amount) / 10 ** minor(entry.data.currency))
  const close = () => {
    if (!dirty || confirm('Discard unsaved changes?')) set({ editor: null })
  }
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  const setValue = (key: string, value: string) =>
    update({
      ...draft,
      data: {
        ...d,
        [key]: value,
        ...(key === 'program' ? { project: '' } : {}),
        ...(key === 'payment' && value === 'Confirmed' && !d.paid ? { paid: today() } : {}),
      },
    })
  const field = (key: string, label: string, type = 'text') => (
    <label>
      {label}
      <input type={type} value={d[key]} onChange={(e) => setValue(key, e.target.value)} />
    </label>
  )
  const area = (key: string, label: string) => (
    <label className="wide">
      {label}
      <textarea value={d[key]} onChange={(e) => setValue(key, e.target.value)} />
    </label>
  )
  const pick = (key: string, label: string, choices: (string | [string, string])[]) => (
    <Select name={label} value={d[key]} choices={choices} onChange={(v) => setValue(key, v)} />
  )
  const programOptions = byKind(records, 'program')
    .filter((r) => r.id === d.program || r.data.state === 'Active')
    .map((r) => [r.id, r.title] as [string, string])
  const cols = columns(records)
  const submit = () => {
    try {
      if (!draft.title.trim()) throw Error('Enter a title.')
      if (kind === 'program' && d.url && !/^https?:\/\/[^\s]+$/i.test(d.url))
        throw Error('Enter a valid HTTP or HTTPS program URL.')
      if (kind === 'finding' && !d.program) throw Error('Select a program.')
      const data = { ...d }
      if (kind === 'finding') data.amount = amount(amountText, d.currency)
      if (kind === 'note' && !d.folder.trim()) data.folder = 'General'
      save({ ...draft, title: draft.title.trim(), data })
    } catch (err) {
      fail(err)
    }
  }
  const insert = (left: string, right = '') => {
    const el = text.current!
    const start = el.selectionStart,
      end = el.selectionEnd
    setValue('body', d.body.slice(0, start) + left + d.body.slice(start, end) + right + d.body.slice(end))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + left.length, end + left.length)
    })
  }
  return (
    <dialog
      className="editor"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>
          {entry.updated ? 'Edit' : 'New'} {kind}
        </h2>
        <button title="Close" onClick={close}>
          <X />
        </button>
      </header>
      <div className="form">
        <label className="wide">
          Title
          <input
            autoFocus
            maxLength={240}
            value={draft.title}
            onChange={(e) => update({ ...draft, title: e.target.value })}
          />
        </label>
        {kind === 'program' && (
          <>
            {pick('platform', 'Platform', platforms)}
            {field('url', 'Program URL', 'url')}
            {field('tags', 'Tags (comma-separated)')}
            {field('range', 'Reward range')}
            {area('scope', 'Authorized scope')}
            {area('excluded', 'Out-of-scope assets')}
            {area('restrictions', 'Testing restrictions')}
            {area('disclosure', 'Disclosure policy')}
            {area('notes', 'Personal notes')}
          </>
        )}
        {kind === 'project' && (
          <>
            {pick('program', 'Program', [['', 'Unassigned'], ...programOptions])}
            {pick('state', 'Status', ['Active', 'Paused', 'Completed'])}
            {area('notes', 'Project notes')}
          </>
        )}
        {kind === 'finding' && (
          <>
            {pick('program', 'Program', programOptions)}
            {pick('project', 'Project', [
              ['', 'Unassigned'],
              ...byKind(records, 'project')
                .filter((x) => x.data.program === d.program)
                .map((x) => [x.id, x.title] as [string, string]),
            ])}
            {pick('severity', 'Severity', severity)}
            {pick(
              'stage',
              'Status',
              cols.map((c, i) => [stages[i] ?? c, c]),
            )}
            {field('vector', 'CVSS vector')}
            {field('score', 'CVSS score (0–10)', 'number')}
            {field('cwe', 'CWE classification')}
            {field('component', 'Affected component')}
            {area('description', 'Description')}
            {area('steps', 'Reproduction notes')}
            {area('impact', 'Impact')}
            {area('remediation', 'Remediation recommendations')}
            {field('date', 'Submission date', 'date')}
            {pick('payment', 'Reward status', ['None', 'Pending', 'Confirmed'])}
            {d.payment !== 'None' && (
              <>
                <label>
                  Reward amount
                  <input inputMode="decimal" value={amountText} onChange={(e) => price(e.target.value)} />
                </label>
                {pick('currency', 'Currency', currencies)}
                {d.payment === 'Confirmed' && field('paid', 'Confirmation date', 'date')}
              </>
            )}
          </>
        )}
        {kind === 'note' && (
          <>
            {field('folder', 'Folder')}
            <div className="actions">
              <button title="Heading" onClick={() => insert('## ')}>
                <Heading2 />
              </button>
              <button title="Checklist" onClick={() => insert('- [ ] ')}>
                <CheckSquare />
              </button>
              <button title="Code block" onClick={() => insert('```\n', '\n```')}>
                <Code />
              </button>
              <button onClick={() => show(!preview)}>
                <Eye />
                {preview ? 'Edit' : 'Preview'}
              </button>
            </div>
            <div className="wide">
              {preview ? (
                <Render text={d.body} />
              ) : (
                <textarea
                  ref={text}
                  className="notes"
                  aria-label="Markdown"
                  value={d.body}
                  onChange={(e) => setValue('body', e.target.value)}
                />
              )}
            </div>
            {entry.updated && (
              <div className="wide">
                <button
                  className="btn"
                  onClick={() =>
                    history(entry.id)
                      .then((v) => {
                        list(v)
                        if (!v.length) notify('No previous versions.')
                      })
                      .catch(fail)
                  }
                >
                  <History />
                  Version history
                </button>
                {versions.map((v) => (
                  <button
                    className="line"
                    key={v.saved}
                    onClick={() => {
                      update({ ...draft, title: v.title, data: v.data })
                      show(true)
                    }}
                  >
                    {v.title} · {new Date(v.saved).toLocaleString()} · Restore draft
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {['note', 'finding'].includes(kind) && (
          <section className="wide">
            <h3>Evidence</h3>
            {entry.updated ? (
              <>
                <label className="btn upload">
                  <Paperclip />
                  Attach files
                  <input
                    type="file"
                    multiple
                    onChange={(e) => {
                      if (e.target.files) files(entry.id, e.target.files)
                      e.target.value = ''
                    }}
                  />
                </label>
                {evidence
                  .filter((e) => e.owner === entry.id)
                  .map((e) => (
                    <Attachment key={e.id} item={e} />
                  ))}
              </>
            ) : (
              <small>Save this record before attaching files.</small>
            )}
          </section>
        )}
      </div>
      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}
      <footer>
        {entry.updated && kind !== 'program' && (
          <button
            title="Delete record"
            onClick={() =>
              remove(entry).then(() => {
                if (!useDesk.getState().records.some((r) => r.id === entry.id)) set({ editor: null })
              })
            }
          >
            <Trash2 />
            Delete
          </button>
        )}
        <div className="grow" />
        {kind === 'finding' && entry.updated && (
          <button className="btn" disabled={dirty} onClick={() => set({ editor: null, report: entry })}>
            <FileDown />
            Export report
          </button>
        )}
        <button className="btn" onClick={close}>
          Cancel
        </button>
        <button className="primary" disabled={busy} onClick={submit}>
          <Save />
          Save {kind}
        </button>
      </footer>
    </dialog>
  )
}
