import { useEffect, useRef, useState } from 'react'
import { X, Download } from 'lucide-react'
import { getSettings } from '../model'
import { set, useDesk, output, fail } from '../store'
import { report, pdf } from '../reports'
import { Render } from './Editor'
export function Export() {
  const state = useDesk()
  const settings = getSettings(state.records)
  const [terms, edit] = useState(settings.data.redact)
  const [automatic, toggle] = useState(true)
  const [format, choose] = useState('Markdown')
  const [busy, working] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  const close = () => set({ report: null })
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  const data = report(state.report!, state, settings.data.template, terms, automatic)
  const send = async () => {
    working(true)
    try {
      if (format === 'PDF') await output('report.pdf', await pdf(data.markdown))
      else if (format === 'JSON') await output('report.json', data.json)
      else await output('report.md', data.markdown)
    } catch (e) {
      fail(e)
    } finally {
      working(false)
    }
  }
  return (
    <dialog ref={ref} className="editor" onCancel={close}>
      <header>
        <h2>Report preview</h2>
        <button title="Close" onClick={close}>
          <X />
        </button>
      </header>
      <div className="form">
        <label className="wide">
          Redact exact phrases, one per line
          <textarea value={terms} onChange={(e) => edit(e.target.value)} />
        </label>
        <label className="wide row">
          <input type="checkbox" checked={automatic} onChange={(e) => toggle(e.target.checked)} />
          Mask common email, IP and secret patterns
        </label>
        <p className="wide">
          Review the final text for sensitive information. Evidence names are included, files stay local.
        </p>
        <div className="wide">
          {format === 'JSON' ? <pre>{data.json}</pre> : <Render text={data.markdown} />}
        </div>
      </div>
      {state.message && (
        <div className="notice" role="status">
          {state.message}
        </div>
      )}
      <footer>
        {['Markdown', 'PDF', 'JSON'].map((f) => (
          <button key={f} className="btn" aria-pressed={format === f} onClick={() => choose(f)}>
            {f}
          </button>
        ))}
        <div className="grow" />
        <button className="primary" onClick={send} disabled={busy}>
          <Download />
          Export {format}
        </button>
      </footer>
    </dialog>
  )
}
